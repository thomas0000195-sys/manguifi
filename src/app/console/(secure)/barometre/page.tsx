import { notFound } from "next/navigation";
import { requireConsoleUser } from "@/lib/console/guard";
import { loadBarometer } from "@/lib/console/barometerData";
import { mondayGap, MIN_COMPANIES, type Rate } from "@/lib/console/barometer";

const pct = (n: number | null) => (n === null ? "Données insuffisantes" : `${n.toLocaleString("fr-FR")} %`);

function Table({ title, rows }: { title: string; rows: Rate[] }) {
  return (
    <section className="overflow-x-auto rounded-2xl border border-border bg-surface p-4">
      <h2 className="mb-3 font-semibold">{title}</h2>
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-muted"><tr><th className="py-1">Groupe</th><th>Ponctualité</th><th>Jours</th><th>Entreprises</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-t border-border">
              <td className="py-1 capitalize">{r.key}</td><td>{pct(r.rate)}</td><td>{r.days}</td><td>{r.companies}</td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td className="py-2 text-muted" colSpan={4}>Aucun jour travaillé sur la période.</td></tr>}
        </tbody>
      </table>
    </section>
  );
}

export default async function BarometrePage() {
  await requireConsoleUser("owner").catch(() => notFound());
  const b = await loadBarometer(30);
  const gap = mondayGap(b.byWeekday, b.total);

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-xl font-bold">Baromètre de la ponctualité</h1>
      <p className="text-sm text-muted">
        Taux de jours à l&apos;heure sur les 30 derniers jours, calculé avec la même règle que les rapports.
        Un groupe de moins de {MIN_COMPANIES} entreprises n&apos;est jamais affiché.
      </p>
      <p className="text-xs text-muted">
        {b.analysedEmployees} employé(s) analysé(s), au plus {b.cappedAt} par passage.
        {gap !== null ? ` Écart du lundi par rapport à la moyenne : ${gap} point(s).` : ""}
      </p>

      <Table title="Ensemble" rows={b.total} />
      <Table title="Par secteur" rows={b.bySector} />
      <Table title="Par jour de la semaine" rows={b.byWeekday} />
      <Table title="Par tranche horaire d'arrivée" rows={b.byHour} />
      <Table title="Par mois" rows={b.byMonth} />

      <p className="text-sm"><a href="/api/console/barometre/pdf" className="underline">Télécharger le baromètre trimestriel (PDF)</a></p>
    </div>
  );
}
