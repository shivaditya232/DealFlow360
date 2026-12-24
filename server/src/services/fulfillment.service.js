import prisma from "../config/prisma.js";
import { logAction } from "./audit.service.js";
import { broadcast } from "../sockets/index.js";
import { checkAndMarkFulfilled } from "./stock.service.js";

/**
 * Ships a CONFIRMED quotation: runs the warehouse split for each physical line and
 * creates FulfillmentSplit rows, decrementing stock. Whatever stock can't cover is
 * recorded as a backorder. Services and software (Product.isPhysical = false) have
 * nothing to ship and are skipped.
 *
 * Safe to call again: lines that already have splits are left alone.
 *
 * @returns {Promise<boolean>} false if a line couldn't be processed yet because the
 *   company has no warehouse
 */
export async function triggerFulfillment(companyId, quotationId) {
  const quotation = await prisma.quotation.findFirst({
    where: { id: quotationId, companyId },
    include: { lines: { include: { product: { select: { isPhysical: true } } } } },
  });
  if (!quotation) return true;

  let complete = true;
  let newBackorder = false;

  for (const line of quotation.lines) {
    if (!line.product.isPhysical) continue;
    const result = await fulfillLine(companyId, line);
    if (result === "NO_WAREHOUSE") complete = false;
    if (result === "BACKORDERED") newBackorder = true;
  }

  if (newBackorder) {
    await logAction({
      companyId,
      userId: null,
      entityType: "Quotation",
      entityId: quotationId,
      action: "BACKORDER_CREATED",
      metadata: { reason: "Insufficient stock at time of confirmation" },
    });
    broadcast(quotationId, { event: "BACKORDER_CREATED" });
  }
  await checkAndMarkFulfilled(companyId, quotationId, "SYSTEM:INITIAL_FULFILLMENT");
  return complete;
}

/**
 * Splits `needed` units over the available warehouses. Fewest shipments first,
 * shippingCostWeight as tiebreaker.
 */
function planSplits(available, needed) {
  const capable = available
    .filter((sl) => sl.sellable >= needed)
    .sort((a, b) => a.shippingCostWeight - b.shippingCostWeight);
  if (capable.length > 0) return { splits: [{ ...capable[0], qty: needed }], remaining: 0 };

  // Largest stock first = fewest warehouses
  const sorted = [...available].sort(
    (a, b) => b.sellable - a.sellable || a.shippingCostWeight - b.shippingCostWeight
  );
  const splits = [];
  let remaining = needed;
  for (const wh of sorted) {
    if (remaining <= 0) break;
    const qty = Math.min(wh.sellable, remaining);
    splits.push({ ...wh, qty });
    remaining -= qty;
  }
  return { splits, remaining };
}

/** @returns {Promise<"SHIPPED"|"BACKORDERED"|"ALREADY_DONE"|"NO_WAREHOUSE">} */
async function fulfillLine(companyId, line) {
  return prisma.$transaction(async (tx) => {
    // Lock the line, then this product's stock rows. A second run for the same
    // order waits here and then sees the splits; a competing order for the same
    // product waits and then reads the reduced stock, so nothing is oversold.
    await tx.$queryRaw`SELECT "id" FROM "QuotationLine" WHERE "id" = ${line.id} FOR NO KEY UPDATE`;
    if ((await tx.fulfillmentSplit.count({ where: { quotationLineId: line.id } })) > 0) return "ALREADY_DONE";

    await tx.$queryRaw`SELECT "id" FROM "StockLevel" WHERE "companyId" = ${companyId} AND "productId" = ${line.productId} ORDER BY "id" FOR NO KEY UPDATE`;

    // Stock held for this very line is available to it, so release that first.
    const held = await tx.stockReservation.findMany({ where: { quotationLineId: line.id, status: "HELD" } });
    for (const r of held) {
      await tx.stockLevel.update({
        where: { id: r.stockLevelId },
        data: { quantityReserved: { decrement: r.quantityReserved } },
      });
      await tx.stockReservation.update({ where: { id: r.id }, data: { status: "CONSUMED" } });
    }

    let stockLevels = await tx.stockLevel.findMany({
      where: { productId: line.productId, companyId },
      include: { warehouse: true },
    });

    // Never stocked: open an empty stock row in the cheapest warehouse, so there is
    // something to backorder against and to restock.
    if (stockLevels.length === 0) {
      const warehouse = await tx.warehouse.findFirst({
        where: { companyId },
        orderBy: { shippingCostWeight: "asc" },
      });
      if (!warehouse) return "NO_WAREHOUSE";
      const created = await tx.stockLevel.upsert({
        where: { warehouseId_productId: { warehouseId: warehouse.id, productId: line.productId } },
        create: {
          warehouseId: warehouse.id,
          productId: line.productId,
          companyId,
          quantityAvailable: 0,
          replenishmentThreshold: 10,
        },
        update: {},
      });
      stockLevels = [{ ...created, warehouse }];
    }

    const levels = stockLevels.map((sl) => ({
      stockLevelId: sl.id,
      warehouseId: sl.warehouseId,
      shippingCostWeight: Number(sl.warehouse.shippingCostWeight),
      sellable: sl.quantityAvailable - sl.quantityReserved,
    }));
    const { splits, remaining } = planSplits(levels.filter((sl) => sl.sellable > 0), line.quantity);

    const now = new Date();
    for (const split of splits) {
      await tx.fulfillmentSplit.create({
        data: {
          quotationLineId: line.id,
          warehouseId: split.warehouseId,
          stockLevelId: split.stockLevelId,
          quantityFulfilled: split.qty,
          isBackorder: false,
          fulfilledAt: now,
        },
      });
      await tx.stockLevel.update({
        where: { id: split.stockLevelId },
        data: { quantityAvailable: { decrement: split.qty } },
      });
    }

    if (remaining > 0) {
      // The warehouse here is a placeholder; it is set to the real one when the
      // backorder ships (stock.service.js).
      const anchor = splits[0] ?? levels[0];
      await tx.fulfillmentSplit.create({
        data: {
          quotationLineId: line.id,
          warehouseId: anchor.warehouseId,
          stockLevelId: anchor.stockLevelId,
          quantityFulfilled: remaining,
          isBackorder: true,
          fulfilledAt: null,
        },
      });
      return "BACKORDERED";
    }
    return "SHIPPED";
  }, { timeout: 15000 });
}
