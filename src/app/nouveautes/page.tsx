import { requireUser } from "@/lib/guard";
import { prisma } from "@/lib/prisma";

/** Nouveautés publiées, visibles par les administrateurs. Consulter la page marque tout comme lu. */
export default async function NouveautesPage() {
  const user = await requireUser(["ADMIN", "RESPONSABLE"]);
  const releases = await prisma.releaseNote.findMany({
    where: { publishedAt: { not: null } },
    orderBy: { publishedAt: "desc" },
    take: 30,
    select: { id: true, version: true, title: true, body: true, publishedAt: true },
  });
  await prisma.user.update({ where: { id: user.id }, data: { releasesSeenAt: new Date() } }).catch(() => undefined);

  return (
    <div className="mx-auto max-w-2xl space-y-4 p-4">
      <h1 className="text-xl font-bold">Nouveautés</h1>
      {releases.length === 0 && <p className="text-sm text-muted">Aucune nouveauté pour le moment.</p>}
      {releases.map((r) => (
        <article key={r.id} className="rounded-2xl border border-border bg-surface p-4">
          <p className="text-xs text-muted">Version {r.version} · {r.publishedAt?.toLocaleDateString("fr-FR")}</p>
          <h2 className="mt-1 font-semibold">{r.title}</h2>
          <p className="mt-2 whitespace-pre-line text-sm">{r.body}</p>
        </article>
      ))}
    </div>
  );
}
