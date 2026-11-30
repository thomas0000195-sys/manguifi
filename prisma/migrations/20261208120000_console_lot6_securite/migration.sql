-- Console lot 6 : révocation d'urgence des sessions, historique des connexions console.
-- Non destructive : une colonne nullable et une table.
-- Retour arrière : DROP TABLE "ConsoleLogin"; ALTER TABLE "Organization" DROP COLUMN "sessionsRevokedAt";

-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "sessionsRevokedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "ConsoleLogin" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "ip" TEXT,
    "userAgent" TEXT,
    "deviceKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConsoleLogin_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ConsoleLogin_userId_createdAt_idx" ON "ConsoleLogin"("userId", "createdAt");

