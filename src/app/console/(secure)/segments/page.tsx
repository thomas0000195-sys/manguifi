import { notFound } from "next/navigation";
import Link from "next/link";
import { requireConsoleUser } from "@/lib/console/guard";
import { loadSegments } from "@/lib/console/segmentsData";

const pct = (n: number | null) => (n === null ? "—" : `${n} %`);
const fcfa = (n: number | null) => (n === null ? "—" : `${n.toLocaleString("fr-FR").replace(/ | /g, " ")} FCFA`);

export default async function SegmentsPage() {
  await requireConsoleUser("owner").catch(() => notFound());
  const s = await loadSegments();

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-xl font-bold">Segments et cohortes</h1>
      <p className="text-sm text-muted">Agrégats uniquement. Un groupe de moins de 5 entreprises affiche « — ».</p>

      <section className="overflow-x-auto rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-3 font-semibold">Rétention par cohorte d&apos;inscription</h2>
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted"><tr><th className="py-1">Cohorte</th><th>Entreprises</th><th>M+1</th><th>M+3</th><th>M+6</th><th>M+12</th></tr></thead>
          <tbody>
            {s.cohorts.map((c) => (
              <tr key={c.cohort} className="border-t border-border">
                <td className="py-1">{c.cohort}</td><td>{c.size}</td>
                {c.values.map((v, i) => <td key={i}>{pct(v)}</td>)}
              </tr>
            ))}
            {s.cohorts.length === 0 && <tr><td className="py-2 text-muted" colSpan={6}>Aucune entreprise.</td></tr>}
          </tbody>
        </table>
      </section>

      <section className="overflow-x-auto rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-3 font-semibold">Par secteur d&apos;activité</h2>
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted"><tr><th className="py-1">Secteur</th><th>Entreprises</th><th>Conversion essai</th><th>Revenu moyen (payants)</th><th>Employés moyens</th></tr></thead>
          <tbody>
            {s.sectors.map((r) => (
              <tr key={r.sector} className="border-t border-border">
                <td className="py-1 capitalize">{r.sector}</td><td>{r.companies}</td><td>{pct(r.companies >= 5 ? r.conversionPct : null)}</td><td>{fcfa(r.companies >= 5 ? r.avgMrr : null)}</td><td>{r.companies >= 5 ? (r.avgEmployees ?? "—") : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-1 font-semibold">Comptes fantômes</h2>
        <p className="mb-3 text-xs text-muted">Part des employés créés sans pointage sur 30 jours (entreprises d&apos;au moins 5 employés).</p>
        <ul className="divide-y divide-border text-sm">
          {s.ghosts.map((g) => (
            <li key={g.id} className="flex justify-between py-2">
              <Link href={`/console/entreprises/${g.id}`} className="hover:underline">{g.name}</Link>
              <span>{g.ratio} % sur {g.created} employés</span>
            </li>
          ))}
          {s.ghosts.length === 0 && <li className="py-2 text-muted">Aucun compte fantôme détecté.</li>}
        </ul>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-1 font-semibold">Potentiel de montée en gamme</h2>
        <p className="mb-3 text-xs text-muted">Clients actifs à 80 % ou plus de leur limite d&apos;employés.</p>
        <ul className="divide-y divide-border text-sm">
          {s.upgrades.map((u) => (
            <li key={u.id} className="flex flex-wrap justify-between gap-2 py-2">
              <Link href={`/console/entreprises/${u.id}`} className="hover:underline">{u.name}</Link>
              <span>{u.plan} → {u.next ?? "sur devis"} · +{fcfa(u.extraMonthly)} / mois</span>
            </li>
          ))}
          {s.upgrades.length === 0 && <li className="py-2 text-muted">Aucun client proche de sa limite.</li>}
        </ul>
      </section>
    </div>
  );
}
