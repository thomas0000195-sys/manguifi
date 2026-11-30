import { readViewAs } from "@/lib/console/viewAs";

/**
 * Bandeau affiché pendant une session « voir en tant que ». Rappelle que la
 * consultation est en lecture seule et donne l'heure de fin.
 */
export default async function ViewAsBanner() {
  const session = await readViewAs();
  if (!session) return null;
  const end = session.expiresAt.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  return (
    <div className="flex flex-wrap items-center justify-center gap-3 bg-amber-500 px-4 py-2 text-center text-sm font-medium text-navy-950" role="status">
      <span>Lecture seule : support Manguifi. Fin de session à {end}.</span>
      <a href="/api/console/viewas/stop" className="rounded-lg bg-navy-950 px-3 py-1 text-xs font-semibold text-white">Quitter</a>
    </div>
  );
}
