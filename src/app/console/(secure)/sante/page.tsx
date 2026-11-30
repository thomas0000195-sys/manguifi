import { getHealth } from "@/lib/console/health";
import { prisma } from "@/lib/prisma";
import { runSubscriptionJobNowAction } from "@/app/actions/console-ops";
import ConsoleForm from "../entreprises/ConsoleForm";

/** Anomalies de pointage des 7 derniers jours, agrégées par entreprise (pas de détail individuel). */
async function loadAnomalies() {
  const since7 = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const grouped = await prisma.attendance.groupBy({
    by: ["orgId", "anomalyType"],
    where: { isAnomaly: true, timestamp: { gte: since7 }, org: { isDemo: false, users: { none: { role: "SUPER_ADMIN" } } } },
    _count: { _all: true },
    orderBy: { _count: { orgId: "desc" } },
    take: 100,
  });
  const names = await prisma.organization.findMany({
    where: { id: { in: [...new Set(grouped.map((g) => g.orgId))] } },
    select: { id: true, name: true },
  });
  const nameOf = new Map(names.map((n) => [n.id, n.name]));
  return grouped.map((g) => ({
    orgId: g.orgId,
    name: nameOf.get(g.orgId) ?? "—",
    anomalyType: g.anomalyType,
    count: g._count._all,
  }));
}

function mb(bytes: number) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

export default async function HealthPage() {
  const [h, anomalies] = await Promise.all([getHealth(), loadAnomalies()]);
  const maxErr = Math.max(1, ...h.errorsByHour.map((e) => e.count));

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">Santé du système</h1>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="text-sm font-semibold">Tâches planifiées</h2>
        {h.jobs.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Aucun passage enregistré pour l&apos;instant.</p>
        ) : (
          <ul className="mt-2 divide-y divide-border text-sm">
            {h.jobs.map((j) => (
              <li key={j.name} className="py-2">
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="font-medium">{j.name}</span>
                  <span className={j.overdue || j.status !== "ok" ? "text-red-700" : "text-navy-800"}>
                    {j.overdue ? "En retard" : j.status === "ok" ? "OK" : "Erreur"}
                  </span>
                </div>
                <p className="text-xs text-muted">Dernier passage : {j.lastRunAt.toLocaleString("fr-FR")} · {j.durationMs} ms</p>
                {j.error && <p className="text-xs text-red-700">{j.error}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="grid gap-3 md:grid-cols-2">
        <div className="rounded-2xl border border-border bg-surface p-4">
          <p className="text-xs text-muted">Taille de la base</p>
          <p className="mt-1 text-2xl font-bold">{mb(h.databaseBytes)}</p>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-4">
          <p className="text-xs text-muted">Erreurs sur 24 h</p>
          <p className="mt-1 text-2xl font-bold">{h.errorsByHour.reduce((a, e) => a + e.count, 0)}</p>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="text-sm font-semibold">Erreurs par heure (24 h)</h2>
        <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="mt-3 h-24 w-full" role="img" aria-label="Erreurs par heure">
          {h.errorsByHour.map((e, i) => {
            const width = 100 / Math.max(1, h.errorsByHour.length);
            const height = (e.count / maxErr) * 26;
            return <rect key={i} x={i * width + width * 0.15} y={28 - height} width={width * 0.7} height={height} className="fill-red-500" />;
          })}
        </svg>
        {h.errorsByHour.length === 0 && <p className="text-sm text-muted">Aucune erreur sur les 24 dernières heures.</p>}
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-1 text-sm font-semibold">Relancer la tâche des abonnements</h2>
        <p className="mb-3 text-xs text-muted">Exécute maintenant ce que le cron fait chaque nuit : expirations, impayés, rappels.</p>
        <ConsoleForm action={runSubscriptionJobNowAction} submitLabel="Lancer maintenant" />
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-1 text-sm font-semibold">Anomalies de pointage (7 jours)</h2>
        <p className="mb-3 text-xs text-muted">Pointages signalés comme anormaux, agrégés par entreprise. Aucun détail individuel.</p>
        {anomalies.length === 0 ? (
          <p className="text-sm text-muted">Aucune anomalie.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted">
              <tr><th className="py-1">Entreprise</th><th>Type</th><th>Nombre</th></tr>
            </thead>
            <tbody>
              {anomalies.map((a) => (
                <tr key={`${a.orgId}-${a.anomalyType}`} className="border-t border-border">
                  <td className="py-2">{a.name}</td>
                  <td>{a.anomalyType ?? "non précisé"}</td>
                  <td>{a.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <p className="text-xs text-muted">Les variables d&apos;environnement et les secrets ne sont jamais affichés ici.</p>
    </div>
  );
}
