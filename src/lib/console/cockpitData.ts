import { prisma } from "@/lib/prisma";
import { loadBusinessIndicators, loadFunnel, loadClientHealth } from "./indicatorsData";
import { computeHealthScore, changePct, goalProgress, quarterOfDay, type HealthComponents } from "./cockpit";
import { monthKey } from "./finance";

const DAY = 24 * 60 * 60 * 1000;
/** Hors organisation interne, démo et archives. */
const REAL_ORG = { isDemo: false, deletedAt: null, users: { none: { role: "SUPER_ADMIN" as const } } };

/** Libellés lisibles des actions tracées, sans donnée personnelle. */
const ACTION_LABELS: Record<string, string> = {
  "console.company_created": "Nouvelle entreprise",
  "console.subscription_created": "Abonnement créé",
  "console.subscription_changed": "Changement de formule",
  "console.payment_recorded": "Paiement enregistré",
  "console.trial_extended": "Essai prolongé",
  "console.ticket_updated": "Ticket mis à jour",
  "console.ticket_replied": "Réponse à un ticket",
  "console.company_suspended": "Entreprise suspendue",
  "console.company_reactivated": "Entreprise réactivée",
  "console.company_archived": "Entreprise archivée",
  "console.promo_applied": "Code promo appliqué",
  "console.derogation_granted": "Dérogation accordée",
  "console.announcement_created": "Bannière publiée",
};

export async function loadCockpit(now: Date = new Date()) {
  const startMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const startPrevMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const startToday = new Date(now);
  startToday.setUTCHours(0, 0, 0, 0);
  const since30 = new Date(now.getTime() - 30 * DAY);

  const [biz, funnel, health, snapshot30, collectedMonth, collectedPrevMonth, collected30, punchesMonth, punchesPrevMonth, criticalIncidents, todayPunches, feedAudit, feedPayments, feedErrors, goals, activeEmployees, prevSnapshot] = await Promise.all([
    loadBusinessIndicators(now),
    loadFunnel(),
    loadClientHealth(now),
    prisma.metricSnapshot.findFirst({ where: { day: { lte: since30 } }, orderBy: { day: "desc" } }),
    prisma.payment.aggregate({ where: { paidAt: { gte: startMonth } }, _sum: { amount: true } }),
    prisma.payment.aggregate({ where: { paidAt: { gte: startPrevMonth, lt: startMonth } }, _sum: { amount: true } }),
    prisma.payment.aggregate({ where: { paidAt: { gte: since30 } }, _sum: { amount: true } }),
    prisma.attendance.count({ where: { timestamp: { gte: startMonth }, org: REAL_ORG } }),
    prisma.attendance.count({ where: { timestamp: { gte: startPrevMonth, lt: startMonth }, org: REAL_ORG } }),
    prisma.errorLog.count({ where: { severity: "critical", status: { not: "RESOLVED" } } }),
    prisma.attendance.findMany({ where: { timestamp: { gte: startToday }, org: REAL_ORG }, select: { timestamp: true }, take: 50000 }),
    prisma.auditLog.findMany({ where: { action: { in: Object.keys(ACTION_LABELS) }, org: REAL_ORG }, orderBy: { createdAt: "desc" }, take: 12, select: { action: true, createdAt: true, org: { select: { name: true } } } }),
    prisma.payment.findMany({ orderBy: { paidAt: "desc" }, take: 5, select: { amount: true, paidAt: true, subscription: { select: { org: { select: { name: true } } } } } }),
    prisma.errorLog.findMany({ where: { severity: "critical", status: { not: "RESOLVED" } }, orderBy: { createdAt: "desc" }, take: 5, select: { message: true, createdAt: true } }),
    prisma.founderGoal.findMany({ where: { month: monthKey(now) } }),
    prisma.employee.count({ where: { status: "ACTIF", org: REAL_ORG } }),
    prisma.metricSnapshot.findFirst({ where: { day: { lte: new Date(now.getTime() - 31 * DAY) } }, orderBy: { day: "desc" } }),
  ]);

  // Score de santé : chaque composante vient d'une seule source.
  const pending = biz.pendingMonthly;
  const collectedRecent = collected30._sum.amount ?? 0;
  const components: HealthComponents = {
    mrrGrowthPct: snapshot30 && snapshot30.mrr > 0 ? changePct(biz.mrr, snapshot30.mrr) : null,
    retentionPct: 100 - biz.churnRate * 100,
    collectionPct: collectedRecent + pending > 0 ? (collectedRecent / (collectedRecent + pending)) * 100 : null,
    activationPct: funnel.total > 0 ? (funnel.counts.punch / funnel.total) * 100 : null,
    criticalIncidents,
  };
  const score = computeHealthScore(components);

  // Pointages par tranche de 15 minutes aujourd'hui.
  const quarters = new Array<number>(96).fill(0);
  for (const p of todayPunches) quarters[quarterOfDay(p.timestamp)]++;

  const daysInMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
  const dayOfMonth = now.getUTCDate();
  const collectedMonthValue = collectedMonth._sum.amount ?? 0;
  const goalValues: Record<string, number> = { mrr: biz.mrr, payants: biz.activePaying, encaisse: collectedMonthValue };

  const feed = [
    ...feedAudit.map((a) => ({ at: a.createdAt, label: ACTION_LABELS[a.action] ?? a.action, company: a.org.name })),
    ...feedPayments.map((p) => ({ at: p.paidAt, label: `Paiement de ${p.amount.toLocaleString("fr-FR")} FCFA`, company: p.subscription.org.name })),
    ...feedErrors.map((e) => ({ at: e.createdAt, label: `Incident critique : ${e.message.slice(0, 80)}`, company: null as string | null })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, 20);

  return {
    score,
    kpis: {
      mrr: { value: biz.mrr, change: snapshot30 ? changePct(biz.mrr, snapshot30.mrr) : null },
      payants: { value: biz.activePaying, change: snapshot30 ? changePct(biz.activePaying, snapshot30.payingCompanies) : null },
      essais: { value: biz.trials, change: snapshot30 ? changePct(biz.trials, snapshot30.trialCompanies) : null },
      employes: { value: activeEmployees, change: prevSnapshot ? changePct(activeEmployees, prevSnapshot.activeEmployees) : null },
      pointagesMois: { value: punchesMonth, change: changePct(punchesMonth, punchesPrevMonth) },
      encaissementsMois: { value: collectedMonthValue, change: changePct(collectedMonthValue, collectedPrevMonth._sum.amount ?? null) },
    },
    hasHistory: !!snapshot30,
    goals: goals.map((g) => {
      const current = goalValues[g.indicator] ?? 0;
      return { indicator: g.indicator, target: g.target, current, ...goalProgress(current, g.target, dayOfMonth, daysInMonth) };
    }),
    punchesQuarters: quarters,
    feed,
    toProcess: {
      trialsExpiringSoon: biz.trialsExpiringSoon,
      unpaid: health.unpaid.length,
      inactive: health.inactive.length,
      criticalIncidents,
    },
  };
}
