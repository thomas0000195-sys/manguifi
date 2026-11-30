import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { loadBusinessIndicators, loadClientHealth } from "@/lib/console/indicatorsData";
import { INACTIVITY_DAYS } from "@/lib/console/indicatorsData";

function Card({ label, value, href }: { label: string; value: string | number; href?: string }) {
  const inner = (
    <div className="rounded-2xl border border-border bg-surface p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-2xl font-bold text-navy-950">{value}</p>
    </div>
  );
  return href ? <Link href={href}>{inner}</Link> : inner;
}

function fcfa(n: number) {
  return `${n.toLocaleString("fr-FR")} FCFA`;
}

export default async function ConsoleDashboardPage() {
  const now = new Date();
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);

  const [biz, health, payingCompanies, activeEmployees, punchesToday, unresolved] = await Promise.all([
    loadBusinessIndicators(now),
    loadClientHealth(now),
    prisma.subscription.count({ where: { status: "ACTIF", org: { deletedAt: null, isDemo: false, users: { none: { role: "SUPER_ADMIN" } } } } }),
    prisma.employee.count({ where: { status: "ACTIF", org: { isDemo: false, deletedAt: null, users: { none: { role: "SUPER_ADMIN" } } } } }),
    prisma.attendance.count({ where: { timestamp: { gte: startOfDay }, org: { isDemo: false, deletedAt: null, users: { none: { role: "SUPER_ADMIN" } } } } }),
    prisma.errorLog.count({ where: { status: { not: "RESOLVED" } } }),
  ]);

  const toProcess: { text: string; href: string }[] = [];
  if (biz.trialsExpiringSoon > 0) toProcess.push({ text: `${biz.trialsExpiringSoon} essai(s) se terminent dans 7 jours`, href: "/console/entreprises" });
  if (health.unpaid.length > 0) toProcess.push({ text: `${health.unpaid.length} abonnement(s) impayé(s) à relancer`, href: "/console/clients" });
  if (health.inactive.length > 0) toProcess.push({ text: `${health.inactive.length} entreprise(s) sans pointage depuis ${INACTIVITY_DAYS} jours`, href: "/console/clients" });
  if (unresolved > 0) toProcess.push({ text: `${unresolved} erreur(s) non résolue(s)`, href: "/console/erreurs" });

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">Vue d&apos;ensemble</h1>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Card
          label="Entreprises payantes / essai / suspendues"
          value={`${payingCompanies} / ${biz.trials} / ${biz.suspended}`}
          href="/console/entreprises"
        />
        <Card label="Employés actifs" value={activeEmployees} />
        <Card label="Pointages aujourd'hui" value={punchesToday} />
        <Card label="MRR" value={fcfa(biz.mrr)} href="/console/indicateurs" />
        <Card label="Essais qui expirent (7 j)" value={biz.trialsExpiringSoon} href="/console/entreprises" />
      </div>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="text-sm font-semibold">À traiter</h2>
        {toProcess.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Rien à traiter pour le moment.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {toProcess.map((a) => (
              <li key={a.text}>
                <Link href={a.href} className="block rounded-lg bg-orange-50 px-3 py-2 text-sm text-orange-800">{a.text}</Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
