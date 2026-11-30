-- Console lot 3 : sous-rôles SUPPORT et FINANCE pour les membres de la console.
-- Non destructive : une colonne nullable et un type. NULL = propriétaire.
-- Retour arrière : ALTER TABLE "User" DROP COLUMN "consoleSubRole"; DROP TYPE "ConsoleSubRole";

-- CreateEnum
CREATE TYPE "ConsoleSubRole" AS ENUM ('SUPPORT', 'FINANCE');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "consoleSubRole" "ConsoleSubRole";

