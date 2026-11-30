import { notFound } from "next/navigation";
import Link from "next/link";
import { requireConsoleUser } from "@/lib/console/guard";
import { loadFinance } from "@/lib/console/financeData";

const fcfa = (n: number | null) => (n === null ? "—" : `${n.toLocaleString("fr-FR").replace(/ | /g, " ")} FCFA`);
const pct = (n: number | null) => (n === null ? "—" : `${n.toLocaleString("fr-FR")} %`);

export default async function RentabilitePage() {
  await requireConsoleUser("owner").catch(() => notFound());
  const f = await loadFinance();

  return (
    <div className="max-w-5xl space-y-6">
      <h1 className="text-xl font-bold">Rentabilité</h1>
      <p className="text-sm text-muted">
        <Link href="/api/console/export/journal" className="underline">Journal des ventes (Excel)</Link> · charges mensuelles {fcfa(f.plannedMonthly)}
      </p>

      <section className="overflow-x-auto rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-3 font-semibold">Compte de résultat (12 mois)</h2>
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted"><tr><th className="py-1">Mois</th><th>Revenus</th><th>Charges</th><th>Résultat</th><th>Marge</th></tr></thead>
          <tbody>
            {f.pl.rows.map((r) => (
              <tr key={r.month} className="border-t border-border">
                <td className="py-1">{r.month}</td><td>{fcfa(r.revenue)}</td><td>{fcfa(r.expenses)}</td>
                <td className={r.result < 0 ? "text-red-700" : ""}>{fcfa(r.result)}</td><td>{pct(r.marginPct)}</td>
              </tr>
            ))}
            <tr className="border-t-2 border-border font-semibold">
              <td className="py-1">Total</td><td>{fcfa(f.pl.totals.revenue)}</td><td>{fcfa(f.pl.totals.expenses)}</td>
              <td>{fcfa(f.pl.totals.result)}</td><td>{pct(f.pl.totals.revenue > 0 ? Math.round((f.pl.totals.result / f.pl.totals.revenue) * 1000) / 10 : null)}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-3 font-semibold">Trésorerie prévisionnelle (6 mois, à partir du MRR actuel)</h2>
        <ul className="grid grid-cols-2 gap-2 text-sm md:grid-cols-3">
          {f.cash.map((c) => <li key={c.month} className="rounded-lg bg-navy-50 p-2">Mois {c.month} : {fcfa(c.balance)}</li>)}
        </ul>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-1 font-semibold">Économie unitaire</h2>
        <p className="mb-3 text-xs text-muted">Marge brute sur 30 jours : {pct(f.grossMarginPct)}. CAC sur les nouveaux clients des 30 derniers jours.</p>
        <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-5">
          <div><dt className="text-xs text-muted">ARPA</dt><dd className="font-semibold">{fcfa(f.unit.arpa)}</dd></div>
          <div><dt className="text-xs text-muted">LTV</dt><dd className="font-semibold">{fcfa(f.unit.ltv)}</dd></div>
          <div><dt className="text-xs text-muted">CAC</dt><dd className="font-semibold">{fcfa(f.unit.cac)}</dd></div>
          <div><dt className="text-xs text-muted">LTV / CAC</dt><dd className="font-semibold">{f.unit.ltvCacRatio ?? "—"}</dd></div>
          <div><dt className="text-xs text-muted">Rentabilisation (mois)</dt><dd className="font-semibold">{f.unit.paybackMonths ?? "—"}</dd></div>
        </dl>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-1 font-semibold">Prévision du MRR</h2>
        <p className="mb-3 text-xs text-muted">
          Croissance observée sur 30 jours : {f.hasGrowthHistory ? pct(f.observedGrowthPct) : "pas encore d'historique (0 % retenu)"}.
        </p>
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted"><tr><th className="py-1">Scénario</th><th>3 mois</th><th>6 mois</th><th>12 mois</th><th>Taux mensuel</th></tr></thead>
          <tbody>
            {f.scenarios.map((s) => (
              <tr key={s.scenario} className="border-t border-border">
                <td className="py-1 capitalize">{s.scenario}</td><td>{fcfa(s.m3)}</td><td>{fcfa(s.m6)}</td><td>{fcfa(s.m12)}</td><td>{pct(s.monthlyRatePct)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="overflow-x-auto rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-1 font-semibold">Marge par client</h2>
        <p className="mb-3 text-xs text-muted">Coût mensuel réparti au prorata des pointages des 30 derniers jours. Les clients les moins rentables sont en tête.</p>
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted"><tr><th className="py-1">Entreprise</th><th>Formule</th><th>Revenu / mois</th><th>Coût estimé</th><th>Marge</th></tr></thead>
          <tbody>
            {f.clients.map((c) => (
              <tr key={c.id} className="border-t border-border">
                <td className="py-1"><Link href={`/console/entreprises/${c.id}`} className="hover:underline">{c.name}</Link></td>
                <td>{c.plan ?? "—"}</td><td>{fcfa(c.revenue)}</td><td>{fcfa(c.cost)}</td>
                <td className={c.margin < 0 ? "text-red-700" : ""}>{fcfa(c.margin)}</td>
              </tr>
            ))}
            {f.clients.length === 0 && <tr><td className="py-2 text-muted" colSpan={5}>Aucune entreprise.</td></tr>}
          </tbody>
        </table>
      </section>
    </div>
  );
}
