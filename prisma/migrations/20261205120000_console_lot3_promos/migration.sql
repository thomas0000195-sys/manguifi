-- Console lot 3 : codes promo et remise sur l'abonnement.
-- Non destructive : nouvelles colonnes nullables, nouvelle table et nouveau type.
-- Retour arrière : DROP TABLE "PromoCode"; ALTER TABLE "Subscription" DROP COLUMN "promoCode", DROP COLUMN "promoEndsAt"; DROP TYPE "PromoKind";

-- CreateEnum
CREATE TYPE "PromoKind" AS ENUM ('PERCENT', 'FIXED');

-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN     "promoCode" TEXT,
ADD COLUMN     "promoEndsAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "PromoCode" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "kind" "PromoKind" NOT NULL,
    "value" INTEGER NOT NULL,
    "durationMonths" INTEGER NOT NULL DEFAULT 1,
    "validUntil" TIMESTAMP(3),
    "maxUses" INTEGER,
    "usesCount" INTEGER NOT NULL DEFAULT 0,
    "plans" "PlanCode"[],
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PromoCode_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PromoCode_code_key" ON "PromoCode"("code");

