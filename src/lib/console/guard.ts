import { getConsoleUser } from "@/lib/console/session";
import { canUseArea, type ConsoleArea } from "@/lib/console/permissions";

/**
 * Contrôle serveur à utiliser dans chaque action et chaque route de la console.
 * Ne jamais se fier à l'interface : cette vérification est refaite à chaque appel.
 *
 * `area` indique le domaine de l'action (voir permissions.ts). Sans précision,
 * n'importe quel membre de la console peut lire ; toute écriture doit préciser
 * son domaine.
 */
export async function requireConsoleUser(area: ConsoleArea = "any") {
  const user = await getConsoleUser();
  if (!user) throw new Error("FORBIDDEN");
  if (!canUseArea(user.consoleSubRole, area)) throw new Error("FORBIDDEN");
  return user;
}
