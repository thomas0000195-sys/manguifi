import Link from "next/link";
import { loadBusinessIndicators, loadFunnel } from "@/lib/console/indicatorsData";
import { FUNNEL_STEPS } from "@/lib/console/indicators";

const STEP_LABELS = {
  invitation: "Invitation envoyée",
  site: "Premier site créé",
  employee: "Premier employé ajouté",
  punch: "Premier pointage",
} as const;

function fcfa(n: number) {
  return `${n.toLocaleString("fr-FR")} FCFA`;
}

function pct(n: number) {
  return `${(n * 100).toFixed(1).replace(".", ",")} %`;
}

function Card({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-2xl border border-border bg-surface p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-xl font-bold text-navy-950">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export default async function IndicateursPage() {
  const [biz, funnel] = await Promise.all([loadBusinessIndicators(), loadFunnel()]);

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">Indicateurs</h1>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card label="MRR" value={fcfa(biz.mrr)} hint="Abonnements actifs, mensuel équivalent" />
        <Card label="ARR" value={fcfa(biz.arr)} hint="MRR × 12" />
        <Card label="Encaissé (12 mois)" value={fcfa(biz.collectedLast12Months)} />
        <Card label="En attente (mensuel)" value={fcfa(biz.pendingMonthly)} hint="Abonnements impayés" />
        <Card label="Conversion essai → payant" value={pct(biz.conversionRate)} hint="Parmi les essais terminés" />
        <Card label="Désabonnement mensuel" value={pct(biz.churnRate)} hint="Résiliations sur 30 jours" />
        <Card label="Abonnements payants" value={biz.activePaying} />
        <Card label="En essai" value={biz.trials} />
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-3 font-semibold">Revenu par formule</h2>
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted">
            <tr><th className="py-1">Formule</th><th>Entreprises</th><th>MRR</th></tr>
          </thead>
          <tbody>
            {biz.mrrByPlan.map((row) => (
              <tr key={row.plan} className="border-t border-border">
                <td className="py-2">{row.plan}</td>
                <td>{row.companies}</td>
                <td>{fcfa(row.mrr)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-1 font-semibold">Entonnoir d&apos;activation</h2>
        <p className="mb-3 text-xs text-muted">
          Sur {funnel.total} entreprises. « Admin connecté » n&apos;est pas encore tracé.
        </p>
        <ol className="space-y-2 text-sm">
          {FUNNEL_STEPS.map((step) => {
            const count = funnel.counts[step];
            const width = funnel.total ? Math.round((count / funnel.total) * 100) : 0;
            return (
              <li key={step}>
                <div className="flex justify-between">
                  <span>{STEP_LABELS[step]}</span>
                  <span className="text-muted">{count}</span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-navy-50">
                  <div className="h-2 rounded-full bg-navy-700" style={{ width: `${width}%` }} />
                </div>
              </li>
            );
          })}
        </ol>
        {funnel.blocked.length > 0 && (
          <div className="mt-4">
            <h3 className="text-sm font-semibold">Entreprises bloquées</h3>
            <ul className="mt-2 divide-y divide-border text-sm">
              {funnel.blocked.slice(0, 30).map((b) => (
                <li key={b.id} className="flex justify-between py-2">
                  <Link href={`/console/entreprises/${b.id}`} className="hover:underline">{b.name}</Link>
                  <span className="text-muted">bloquée à : {b.blockedAt ? STEP_LABELS[b.blockedAt] : "—"}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
