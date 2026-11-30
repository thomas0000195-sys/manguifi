-- Console lot 4 : charges de la plateforme, objectifs, instantanés quotidiens, réglages.
-- Non destructive : nouvelles tables et nouveaux types uniquement.
-- Retour arrière : DROP TABLE "PlatformSetting", "MetricSnapshot", "FounderGoal", "PlatformExpense"; DROP TYPE "ExpenseCurrency", "ExpenseFrequency", "ExpenseCategory";

-- CreateEnum
CREATE TYPE "ExpenseCategory" AS ENUM ('HEBERGEMENT', 'BASE_DE_DONNEES', 'EMAIL', 'MESSAGERIE', 'DOMAINE', 'STORES', 'PAIEMENT', 'MARKETING', 'JURIDIQUE', 'AUTRE');

-- CreateEnum
CREATE TYPE "ExpenseFrequency" AS ENUM ('MENSUELLE', 'ANNUELLE', 'PONCTUELLE');

-- CreateEnum
CREATE TYPE "ExpenseCurrency" AS ENUM ('XOF', 'EUR', 'USD');

-- CreateTable
CREATE TABLE "PlatformExpense" (
    "id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "category" "ExpenseCategory" NOT NULL,
    "amountFcfa" INTEGER NOT NULL,
    "currencyOrigin" "ExpenseCurrency" NOT NULL DEFAULT 'XOF',
    "amountOrigin" INTEGER,
    "frequency" "ExpenseFrequency" NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3),
    "nextDueDate" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformExpense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FounderGoal" (
    "id" TEXT NOT NULL,
    "indicator" TEXT NOT NULL,
    "target" INTEGER NOT NULL,
    "month" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FounderGoal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MetricSnapshot" (
    "day" TIMESTAMP(3) NOT NULL,
    "mrr" INTEGER NOT NULL,
    "payingCompanies" INTEGER NOT NULL,
    "trialCompanies" INTEGER NOT NULL,
    "activeEmployees" INTEGER NOT NULL,
    "punchesDay" INTEGER NOT NULL,
    "collectedDay" INTEGER NOT NULL,
    "newCompanies" INTEGER NOT NULL,
    "churnedCompanies" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MetricSnapshot_pkey" PRIMARY KEY ("day")
);

-- CreateTable
CREATE TABLE "PlatformSetting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformSetting_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "PlatformExpense_nextDueDate_idx" ON "PlatformExpense"("nextDueDate");

-- CreateIndex
CREATE UNIQUE INDEX "FounderGoal_indicator_month_key" ON "FounderGoal"("indicator", "month");

