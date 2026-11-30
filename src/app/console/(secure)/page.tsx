import Link from "next/link";
import { loadCockpit } from "@/lib/console/cockpitData";
import { INACTIVITY_DAYS } from "@/lib/console/indicatorsData";

const fcfa = (n: number) => `${n.toLocaleString("fr-FR").replace(/ | /g, " ")} FCFA`;
const fmtTime = (d: Date) => d.toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

function Change({ value }: { value: number | null }) {
  if (value === null) return <span className="text-xs text-muted">Pas encore d&apos;historique</span>;
  const up = value >= 0;
  return <span className={`text-xs font-medium ${up ? "text-green-700" : "text-red-700"}`}>{up ? "▲" : "▼"} {Math.abs(value).toLocaleString("fr-FR")} %</span>;
}

function Kpi({ label, value, change, href }: { label: string; value: string; change: number | null; href?: string }) {
  const body = (
    <div className="rounded-2xl border border-border bg-surface p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-xl font-bold text-navy-950">{value}</p>
      <div className="mt-1"><Change value={change} /></div>
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

export default async function CockpitPage() {
  const c = await loadCockpit();
  const maxQ = Math.max(1, ...c.punchesQuarters);
  const tone = c.score.score >= 70 ? "text-green-700" : c.score.score >= 40 ? "text-orange-700" : "text-red-700";

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">Cockpit</h1>
      <p className="text-sm text-muted"><a href="/api/console/investisseur/pdf" className="underline">Fiche du mois (PDF)</a> · <a href="/api/console/data-room" className="underline">Data room (Excel)</a></p>

      <section className="grid gap-3 md:grid-cols-3">
        <details className="rounded-2xl border border-border bg-surface p-4 md:col-span-1">
          <summary className="cursor-pointer list-none">
            <p className="text-xs text-muted">Score de santé Manguifi</p>
            <p className={`text-4xl font-bold ${tone}`}>{c.score.score}<span className="text-base text-muted"> / 100</span></p>
            <p className="mt-1 text-xs text-muted">Touchez pour voir le détail du calcul</p>
          </summary>
          <ul className="mt-3 space-y-1 text-xs">
            {(Object.keys(c.score.weights) as (keyof typeof c.score.weights)[]).map((k) => (
              <li key={k} className="flex justify-between">
                <span>{({ growth: "Croissance du MRR", retention: "Rétention", collection: "Encaissement", activation: "Activation", incidents: "Incidents critiques" })[k]} (poids {c.score.weights[k]})</span>
                <span className="font-medium">{Math.round(c.score.scores[k])}</span>
              </li>
            ))}
          </ul>
        </details>

        <div className="grid grid-cols-2 gap-3 md:col-span-2 md:grid-cols-3">
          <Kpi label="MRR" value={fcfa(c.kpis.mrr.value)} change={c.kpis.mrr.change} href="/console/indicateurs" />
          <Kpi label="Clients payants" value={String(c.kpis.payants.value)} change={c.kpis.payants.change} href="/console/entreprises" />
          <Kpi label="En essai" value={String(c.kpis.essais.value)} change={c.kpis.essais.change} href="/console/entreprises" />
          <Kpi label="Employés actifs" value={String(c.kpis.employes.value)} change={c.kpis.employes.change} />
          <Kpi label="Pointages du mois" value={c.kpis.pointagesMois.value.toLocaleString("fr-FR")} change={c.kpis.pointagesMois.change} />
          <Kpi label="Encaissé du mois" value={fcfa(c.kpis.encaissementsMois.value)} change={c.kpis.encaissementsMois.change} />
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-3 text-sm font-semibold">Objectifs du mois</h2>
        {c.goals.length === 0 ? (
          <p className="text-sm text-muted">Aucun objectif. Fixez-en dans Finances.</p>
        ) : (
          <ul className="space-y-3 text-sm">
            {c.goals.map((g) => (
              <li key={g.indicator}>
                <div className="flex justify-between"><span>{({ mrr: "MRR", payants: "Clients payants", encaisse: "Encaissé" })[g.indicator] ?? g.indicator}</span><span className="text-muted">{g.current.toLocaleString("fr-FR")} / {g.target.toLocaleString("fr-FR")}</span></div>
                <div className="mt-1 h-2 rounded-full bg-navy-50"><div className="h-2 rounded-full bg-navy-700" style={{ width: `${Math.min(100, g.percent)}%` }} /></div>
                <p className={`mt-1 text-xs ${g.onTrack ? "text-green-700" : "text-orange-700"}`}>Projection de fin de mois : {g.projected.toLocaleString("fr-FR")} {g.onTrack ? "· dans l'objectif" : "· en retard"}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-1 text-sm font-semibold">Pointages aujourd&apos;hui (par tranche de 15 minutes)</h2>
        <svg viewBox="0 0 96 30" preserveAspectRatio="none" className="mt-3 h-24 w-full" role="img" aria-label="Pointages par tranche de 15 minutes">
          {c.punchesQuarters.map((v, i) => <rect key={i} x={i + 0.15} y={28 - (v / maxQ) * 26} width={0.7} height={(v / maxQ) * 26} className="fill-navy-700" />)}
        </svg>
        <p className="mt-1 text-xs text-muted">Aucun nom d&apos;employé n&apos;est affiché.</p>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-3 text-sm font-semibold">Fil d&apos;activité</h2>
        {c.feed.length === 0 ? (
          <p className="text-sm text-muted">Rien de récent.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {c.feed.map((f, i) => (
              <li key={i} className="flex justify-between gap-3 py-2">
                <span>{f.label}{f.company ? <span className="text-muted"> · {f.company}</span> : null}</span>
                <span className="shrink-0 text-xs text-muted">{fmtTime(f.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-3 text-sm font-semibold">À traiter aujourd&apos;hui</h2>
        <ul className="space-y-2 text-sm">
          {c.toProcess.trialsExpiringSoon > 0 && <li><Link href="/console/entreprises" className="block rounded-lg bg-orange-50 px-3 py-2 text-orange-800">{c.toProcess.trialsExpiringSoon} essai(s) se terminent dans 7 jours</Link></li>}
          {c.toProcess.unpaid > 0 && <li><Link href="/console/clients" className="block rounded-lg bg-orange-50 px-3 py-2 text-orange-800">{c.toProcess.unpaid} abonnement(s) impayé(s) à relancer</Link></li>}
          {c.toProcess.inactive > 0 && <li><Link href="/console/clients" className="block rounded-lg bg-orange-50 px-3 py-2 text-orange-800">{c.toProcess.inactive} entreprise(s) sans pointage depuis {INACTIVITY_DAYS} jours</Link></li>}
          {c.toProcess.criticalIncidents > 0 && <li><Link href="/console/erreurs" className="block rounded-lg bg-red-50 px-3 py-2 text-red-700">{c.toProcess.criticalIncidents} incident(s) critique(s) ouvert(s)</Link></li>}
          {c.toProcess.trialsExpiringSoon + c.toProcess.unpaid + c.toProcess.inactive + c.toProcess.criticalIncidents === 0 && <li className="text-muted">Rien à traiter aujourd&apos;hui.</li>}
        </ul>
      </section>
    </div>
  );
}
