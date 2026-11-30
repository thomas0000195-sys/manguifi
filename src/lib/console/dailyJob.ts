import { prisma } from "@/lib/prisma";
import { loadBusinessIndicators } from "./indicatorsData";
import { getConsoleSettings } from "./settings";
import { runSubscriptionJob } from "./subscriptionJob";
import { computeAllClientHealth } from "./clientHealthJob";
import { sendFounderSummaryEmail } from "@/lib/email";

const DAY = 24 * 60 * 60 * 1000;
const startOfUtcDay = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const REAL_ORG = { isDemo: false, deletedAt: null, users: { none: { role: "SUPER_ADMIN" as const } } };

/** Calcule et enregistre l'instantané du jour (une ligne par jour, mise à jour si relancée). */
export async function takeSnapshot(now: Date = new Date()) {
  const day = startOfUtcDay(now);
  const biz = await loadBusinessIndicators(now);
  const since24 = new Date(now.getTime() - DAY);
  const [activeEmployees, punchesDay, collectedDay, newCompanies, churnedCompanies] = await Promise.all([
    prisma.employee.count({ where: { status: "ACTIF", org: REAL_ORG } }),
    prisma.attendance.count({ where: { timestamp: { gte: day }, org: REAL_ORG } }),
    prisma.payment.aggregate({ where: { paidAt: { gte: day } }, _sum: { amount: true } }),
    prisma.organization.count({ where: { createdAt: { gte: since24 }, ...REAL_ORG } }),
    prisma.subscription.count({ where: { status: "RESILIE", updatedAt: { gte: since24 }, org: REAL_ORG } }),
  ]);
  const data = {
    mrr: biz.mrr,
    payingCompanies: biz.activePaying,
    trialCompanies: biz.trials,
    activeEmployees,
    punchesDay,
    collectedDay: collectedDay._sum.amount ?? 0,
    newCompanies,
    churnedCompanies,
  };
  await prisma.metricSnapshot.upsert({ where: { day }, create: { day, ...data }, update: data });
  return { day, ...data };
}

/** Texte du résumé : chiffres du jour, et tendances sur la semaine si l'instantané existe. */
export async function buildSummary(now: Date = new Date(), weekly = false) {
  const today = await prisma.metricSnapshot.findUnique({ where: { day: startOfUtcDay(now) } });
  const weekAgo = await prisma.metricSnapshot.findFirst({ where: { day: { lte: new Date(startOfUtcDay(now).getTime() - 7 * DAY) } }, orderBy: { day: "desc" } });
  const biz = await loadBusinessIndicators(now);
  const fcfa = (n: number) => `${n.toLocaleString("fr-FR").replace(/ | /g, " ")} FCFA`;
  const lines = [
    `Résumé Manguifi du ${startOfUtcDay(now).toLocaleDateString("fr-FR", { timeZone: "UTC" })}`,
    `Nouveaux clients : ${today?.newCompanies ?? 0}`,
    `Paiements reçus : ${fcfa(today?.collectedDay ?? 0)}`,
    `MRR : ${fcfa(biz.mrr)}`,
    `Clients payants : ${biz.activePaying} · en essai : ${biz.trials}`,
    `Essais qui se terminent dans 7 jours : ${biz.trialsExpiringSoon}`,
    `Impayés (mensuel) : ${fcfa(biz.pendingMonthly)}`,
  ];
  if (weekly && weekAgo && today) {
    lines.push(`Sur 7 jours : MRR ${weekAgo.mrr === 0 ? "sans base de comparaison" : `${Math.round(((today.mrr - weekAgo.mrr) / weekAgo.mrr) * 1000) / 10} %`}, clients payants ${today.payingCompanies - weekAgo.payingCompanies >= 0 ? "+" : ""}${today.payingCompanies - weekAgo.payingCompanies}`);
  }
  return { subject: weekly ? "Résumé hebdomadaire Manguifi" : "Résumé quotidien Manguifi", text: lines.join("\n") };
}

/** Tâche quotidienne : instantané, puis résumé (e-mail, lundi : résumé hebdomadaire). */
export async function runDailyJob(now: Date = new Date()) {
  // Les abonnements passent d'abord : le résumé et l'instantané reflètent l'état à jour.
  const subscriptions = await runSubscriptionJob(now);
  await takeSnapshot(now);
  // Événements produit : conservation 13 mois, puis suppression.
  const retentionLimit = new Date(now.getTime() - 396 * 24 * 60 * 60 * 1000);
  await prisma.productEvent.deleteMany({ where: { createdAt: { lt: retentionLimit } } });

  // Santé de chaque entreprise cliente (lot 5), enregistrée chaque jour.
  const health = await computeAllClientHealth(now);
  const settings = await getConsoleSettings();
  if (!settings.summary.enabled) return { subscriptions, health: health.length, snapshot: true, summary: "désactivé" as const };
  const weekly = now.getUTCDay() === 1 && settings.summary.weekly;
  const to = settings.summary.email ?? process.env.FOUNDER_EMAIL ?? process.env.SUPPORT_EMAIL ?? "contact@manguifi.tech";
  const { subject, text } = await buildSummary(now, weekly);
  if (settings.summary.channel === "whatsapp") {
    // Pas d'API WhatsApp Cloud intégrée : le texte est seulement préparé, pas envoyé.
    return { subscriptions, snapshot: true, summary: "whatsapp-non-disponible" as const, text };
  }
  const sent = await sendFounderSummaryEmail(to, subject, text);
  return { subscriptions, snapshot: true, summary: sent ? ("envoyé" as const) : ("échec d'envoi" as const) };
}
