-- Console lot 7 : pipeline de prospects.
-- Non destructive : une table et deux types.
-- Retour arrière : DROP TABLE "Prospect"; DROP TYPE "ProspectSource", "ProspectStage";

-- CreateEnum
CREATE TYPE "ProspectStage" AS ENUM ('A_CONTACTER', 'CONTACTE', 'DEMO_PLANIFIEE', 'DEMO_FAITE', 'ESSAI', 'GAGNE', 'PERDU');

-- CreateEnum
CREATE TYPE "ProspectSource" AS ENUM ('BOUCHE_A_OREILLE', 'LINKEDIN', 'TERRAIN', 'PARRAINAGE', 'PARTENAIRE', 'SITE_WEB');

-- CreateTable
CREATE TABLE "Prospect" (
    "id" TEXT NOT NULL,
    "companyName" TEXT NOT NULL,
    "sector" TEXT,
    "city" TEXT,
    "sizeEstimate" INTEGER,
    "contactName" TEXT,
    "contactPhone" TEXT,
    "contactEmail" TEXT,
    "source" "ProspectSource" NOT NULL DEFAULT 'TERRAIN',
    "stage" "ProspectStage" NOT NULL DEFAULT 'A_CONTACTER',
    "planWanted" TEXT,
    "monthlyValue" INTEGER,
    "nextAction" TEXT,
    "nextActionAt" TIMESTAMP(3),
    "lostReason" TEXT,
    "notes" TEXT,
    "companyId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Prospect_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Prospect_stage_nextActionAt_idx" ON "Prospect"("stage", "nextActionAt");

