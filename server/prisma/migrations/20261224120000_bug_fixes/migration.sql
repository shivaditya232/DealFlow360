-- AlterEnum
ALTER TYPE "ProposalStatus" ADD VALUE 'COUNTERED';

-- AlterTable
ALTER TABLE "User" ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Product" ADD COLUMN "isPhysical" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Quotation" ADD COLUMN "processingPending" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Subscription" ADD COLUMN "endsAt" TIMESTAMP(3);

-- Products that were never stocked anywhere are treated as services/software.
-- An Admin can switch this per product on the edit screen.
UPDATE "Product" p SET "isPhysical" = false
WHERE NOT EXISTS (SELECT 1 FROM "StockLevel" s WHERE s."productId" = p."id");

-- Fixed-tenure subscriptions created so far were billed once for the whole term.
UPDATE "Subscription" s SET "endsAt" = s."currentPeriodEnd"
FROM "QuotationLine" l
WHERE l."id" = s."quotationLineId" AND l."customTenureMonths" IS NOT NULL;

-- Emails and slugs are now always stored lowercase. Rows whose lowercase form
-- is already taken are left alone.
UPDATE "User" u SET "email" = lower(u."email")
WHERE u."email" <> lower(u."email") AND NOT EXISTS (
  SELECT 1 FROM "User" o WHERE o."companyId" = u."companyId" AND o."id" <> u."id" AND lower(o."email") = lower(u."email"));
UPDATE "Customer" c SET "email" = lower(c."email")
WHERE c."email" <> lower(c."email") AND NOT EXISTS (
  SELECT 1 FROM "Customer" o WHERE o."companyId" = c."companyId" AND o."id" <> c."id" AND lower(o."email") = lower(c."email"));
UPDATE "Company" c SET "slug" = lower(c."slug")
WHERE c."slug" <> lower(c."slug") AND NOT EXISTS (
  SELECT 1 FROM "Company" o WHERE o."id" <> c."id" AND lower(o."slug") = lower(c."slug"));

-- Quotations returned for revision used to sit in NEGOTIATING, where the
-- customer could still accept the unapproved discount. Give them back to the rep.
UPDATE "Quotation" q SET "status" = 'DRAFT'
WHERE q."status" = 'NEGOTIATING'
  AND (SELECT a."status" FROM "ApprovalStep" a
       WHERE a."quotationId" = q."id" AND a."actedAt" IS NOT NULL
       ORDER BY a."actedAt" DESC LIMIT 1) = 'RETURNED'
  AND NOT EXISTS (
    SELECT 1 FROM "NegotiationProposal" n
    WHERE n."quotationId" = q."id" AND n."createdAt" > (
      SELECT max(a."actedAt") FROM "ApprovalStep" a WHERE a."quotationId" = q."id"));

-- Approval steps left behind on quotations that are no longer awaiting approval.
DELETE FROM "ApprovalStep" a USING "Quotation" q
WHERE q."id" = a."quotationId" AND a."status" = 'PENDING' AND q."status" <> 'PENDING_APPROVAL';
