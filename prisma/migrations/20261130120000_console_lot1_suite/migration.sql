-- Console lot 1 (suite) : numéro de facture sur les paiements, notes internes.
-- Non destructive : ajout d'une colonne nullable et d'une table.
-- Retour arrière : DROP TABLE "CompanyNote"; DROP INDEX "Payment_invoiceNumber_key"; ALTER TABLE "Payment" DROP COLUMN "invoiceNumber";

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "invoiceNumber" INTEGER;

-- CreateTable
CREATE TABLE "CompanyNote" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompanyNote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CompanyNote_orgId_createdAt_idx" ON "CompanyNote"("orgId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_invoiceNumber_key" ON "Payment"("invoiceNumber");

-- AddForeignKey
ALTER TABLE "CompanyNote" ADD CONSTRAINT "CompanyNote_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

