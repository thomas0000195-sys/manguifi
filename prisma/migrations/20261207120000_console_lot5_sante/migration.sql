-- Console lot 5 : dernière connexion, santé quotidienne par client, événements produit, tâches du fondateur.
-- Non destructive : une colonne nullable et de nouvelles tables.
-- Retour arrière : DROP TABLE "FounderTask", "ProductEvent", "CompanyHealthDaily"; ALTER TABLE "User" DROP COLUMN "lastLoginAt";

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "lastLoginAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "CompanyHealthDaily" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "day" TIMESTAMP(3) NOT NULL,
    "score" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "components" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CompanyHealthDaily_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductEvent" (
    "id" TEXT NOT NULL,
    "companyId" TEXT,
    "userRole" TEXT,
    "eventName" TEXT NOT NULL,
    "platform" TEXT,
    "appVersion" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FounderTask" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "companyId" TEXT,
    "dueDate" TIMESTAMP(3),
    "done" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FounderTask_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CompanyHealthDaily_orgId_day_key" ON "CompanyHealthDaily"("orgId", "day");

-- CreateIndex
CREATE INDEX "ProductEvent_eventName_createdAt_idx" ON "ProductEvent"("eventName", "createdAt");

-- CreateIndex
CREATE INDEX "ProductEvent_companyId_createdAt_idx" ON "ProductEvent"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "FounderTask_done_dueDate_idx" ON "FounderTask"("done", "dueDate");

