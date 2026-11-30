/**
 * Droits des membres de la console. Fonction pure, testée.
 *
 * - Propriétaire (consoleSubRole = null) : tous les droits.
 * - SUPPORT : utilisateurs, tickets, erreurs, « voir en tant que », clients.
 *   Pas de facturation, pas d'export d'abonnements ni de paiements.
 * - FINANCE : abonnements, paiements, factures, dérogations, modules, indicateurs.
 *   Pas de gestion des utilisateurs ni des tickets.
 * - « owner » : réservé au propriétaire (création et archivage d'entreprises,
 *   suspension, communication, équipe, export complet d'une entreprise).
 * - « any » : lecture ouverte à tous les membres de la console.
 */

export type ConsoleArea = "any" | "billing" | "support" | "owner";
export type ConsoleSubRoleValue = "SUPPORT" | "FINANCE";

export function canUseArea(subRole: ConsoleSubRoleValue | null | undefined, area: ConsoleArea): boolean {
  if (area === "any") return true;
  if (!subRole) return true;
  if (area === "owner") return false;
  if (subRole === "SUPPORT") return area === "support";
  return area === "billing";
}
