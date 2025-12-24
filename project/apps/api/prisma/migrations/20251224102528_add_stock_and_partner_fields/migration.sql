-- AlterTable
ALTER TABLE "Account" ADD COLUMN "stockQuantity" DECIMAL DEFAULT 0;
ALTER TABLE "Account" ADD COLUMN "unitPrice" DECIMAL DEFAULT 0;

-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN "partner" TEXT;
