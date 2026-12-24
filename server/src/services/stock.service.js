import prisma from "../config/prisma.js";
import { httpError } from "../utils/httpError.js";
import { logAction } from "./audit.service.js";
import { broadcast } from "../sockets/index.js";

/**
 * Adds stock for a product at a specific warehouse, then ships any open backorders
 * for that product from it, oldest first.
 */
export async function addStock(companyId, { warehouseId, productId, quantity }) {
  const [warehouse, product] = await Promise.all([
    prisma.warehouse.findFirst({ where: { id: warehouseId, companyId } }),
    prisma.product.findFirst({ where: { id: productId, companyId } }),
  ]);
  if (!warehouse) throw httpError(404, "Warehouse not found");
  if (!product) throw httpError(404, "Product not found");

  const { stockLevelId, shipped } = await prisma.$transaction(async (tx) => {
    // The upsert locks this stock row until the transaction ends.
    const stockLevel = await tx.stockLevel.upsert({
      where: { warehouseId_productId: { warehouseId, productId } },
      create: { warehouseId, productId, companyId, quantityAvailable: quantity, replenishmentThreshold: 10 },
      update: { quantityAvailable: { increment: quantity } },
    });
    // Something you keep in a warehouse has to be shipped.
    if (!product.isPhysical) {
      await tx.product.update({ where: { id: productId }, data: { isPhysical: true } });
    }
    await tx.auditLog.create({
      data: {
        companyId,
        entityType: "StockLevel",
        entityId: stockLevel.id,
        action: "STOCK_ADDED",
        metadata: { warehouseId, productId, quantityAdded: quantity, newTotal: stockLevel.quantityAvailable },
      },
    });
    return { stockLevelId: stockLevel.id, shipped: await shipBackorders(tx, companyId, stockLevel) };
  }, { timeout: 15000 });

  for (const s of shipped) {
    broadcast(s.quotationId, { event: "BACKORDER_FULFILLED", splitId: s.splitId, quantityFulfilled: s.quantity });
  }
  for (const quotationId of new Set(shipped.map((s) => s.quotationId))) {
    await checkAndMarkFulfilled(companyId, quotationId);
  }

  return prisma.stockLevel.findUnique({ where: { id: stockLevelId } });
}

/**
 * Ships open backorders for a product out of one stock row.
 *
 * - Enough stock: the backorder row itself becomes a shipped row, now pointing at
 *   the warehouse it really shipped from.
 * - Not enough: a new shipped row is added for the part that can go, and the
 *   original row stays open for the rest, keeping its place in the queue.
 */
async function shipBackorders(tx, companyId, stockLevel) {
  const backorders = await tx.fulfillmentSplit.findMany({
    where: {
      isBackorder: true,
      fulfilledAt: null,
      quotationLine: { productId: stockLevel.productId, quotation: { companyId } },
    },
    include: { quotationLine: { select: { quotationId: true } } },
    orderBy: { id: "asc" }, // oldest backorder first
  });

  const { warehouseId, id: stockLevelId } = stockLevel;
  let sellable = stockLevel.quantityAvailable - stockLevel.quantityReserved;
  const now = new Date();
  const shipped = [];

  for (const split of backorders) {
    if (sellable <= 0) break;
    const owed = split.quantityFulfilled; // on a backorder row this is the outstanding qty
    const quantity = Math.min(owed, sellable);
    const { quotationId } = split.quotationLine;

    // Conditional on the outstanding quantity we just read: a restock of another
    // warehouse may be working through the same queue.
    const { count } = await tx.fulfillmentSplit.updateMany({
      where: { id: split.id, isBackorder: true, quantityFulfilled: owed },
      data:
        quantity === owed
          ? { isBackorder: false, fulfilledAt: now, warehouseId, stockLevelId }
          : { quantityFulfilled: owed - quantity },
    });
    if (count === 0) continue;

    let splitId = split.id;
    if (quantity < owed) {
      const part = await tx.fulfillmentSplit.create({
        data: {
          quotationLineId: split.quotationLineId,
          warehouseId,
          stockLevelId,
          quantityFulfilled: quantity,
          isBackorder: false,
          fulfilledAt: now,
        },
      });
      splitId = part.id;
    }

    await tx.stockLevel.update({
      where: { id: stockLevelId },
      data: { quantityAvailable: { decrement: quantity } },
    });
    await tx.auditLog.create({
      data: {
        companyId,
        entityType: "FulfillmentSplit",
        entityId: splitId,
        action: "BACKORDER_FULFILLED",
        metadata: { quotationId, productId: stockLevel.productId, quantityFulfilled: quantity, warehouseId },
      },
    });

    sellable -= quantity;
    shipped.push({ quotationId, splitId, quantity });
  }
  return shipped;
}

/**
 * Marks a CONFIRMED quotation FULFILLED once every physical line has actually
 * shipped in full. Counting shipped units (rather than "no open backorders") means
 * a line that was never processed can't pass as delivered.
 */
export async function checkAndMarkFulfilled(companyId, quotationId, triggeredBy = "SYSTEM:BACKORDER_CONSOLIDATION") {
  const lines = await prisma.quotationLine.findMany({
    where: { quotationId },
    select: {
      quantity: true,
      product: { select: { isPhysical: true } },
      fulfillmentSplits: { where: { fulfilledAt: { not: null } }, select: { quantityFulfilled: true } },
    },
  });
  const allShipped = lines.every(
    (l) =>
      !l.product.isPhysical ||
      l.fulfillmentSplits.reduce((sum, s) => sum + s.quantityFulfilled, 0) >= l.quantity
  );
  if (!allShipped) return;

  // Conditional, so calling this from two places can't log or announce it twice.
  const { count } = await prisma.quotation.updateMany({
    where: { id: quotationId, status: "CONFIRMED" },
    data: { status: "FULFILLED", lastActivityAt: new Date() },
  });
  if (count === 0) return;

  await logAction({
    companyId,
    entityType: "Quotation",
    entityId: quotationId,
    action: "FULFILLED",
    metadata: { triggeredBy },
  });
  broadcast(quotationId, { event: "QUOTATION_FULFILLED" });
}
