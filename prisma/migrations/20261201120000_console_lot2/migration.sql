-- Console lot 2 (pilotage) : dérogations de limite et modules par entreprise.
-- Non destructive : nouvelles tables et un nouveau type uniquement.
-- Retour arrière : DROP TABLE "CompanyFeature", "LimitException"; DROP TYPE "FeatureKey";

-- CreateEnum
CREATE TYPE "FeatureKey" AS ENUM ('PAYROLL_EXPORT', 'MULTI_SITE', 'ADVANCED_REPORTS');

-- CreateTable
CREATE TABLE "LimitException" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "extraEmployees" INTEGER NOT NULL DEFAULT 0,
    "extraSites" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "reason" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LimitException_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompanyFeature" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "feature" "FeatureKey" NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "updatedById" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanyFeature_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LimitException_orgId_expiresAt_idx" ON "LimitException"("orgId", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "CompanyFeature_orgId_feature_key" ON "CompanyFeature"("orgId", "feature");

-- AddForeignKey
ALTER TABLE "LimitException" ADD CONSTRAINT "LimitException_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyFeature" ADD CONSTRAINT "CompanyFeature_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

