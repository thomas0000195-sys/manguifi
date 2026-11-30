import { prisma } from "@/lib/prisma";
import { decryptDataUrl } from "@/lib/crypto";
import {
  computeMrr,
  computeArr,
  mrrByPlan,
  pendingMonthly,
  trialConversionRate,
  monthlyChurnRate,
  funnelCounts,
  firstBlockedStep,
  type SubscriptionFact,
  type FunnelStep,
} from "./indicators";

const DAY = 24 * 60 * 60 * 1000;
/** Au-delà de ce délai sans pointage, une entreprise est considérée inactive. */
export const INACTIVITY_DAYS = 3;

/** Hors démo et hors archives : seules les entreprises réelles comptent. */
// Hors démo, hors archives, hors organisation interne (celle du propriétaire de la console).
const REAL_ORG = { isDemo: false, deletedAt: null, users: { none: { role: "SUPER_ADMIN" } } } as const;

export async function loadBusinessIndicators(now: Date = new Date()) {
  const subs = await prisma.subscription.findMany({
    where: { org: REAL_ORG },
    select: {
      orgId: true,
      plan: true,
      billingCycle: true,
      priceApplied: true,
      status: true,
      trialEndDate: true,
      updatedAt: true,
      _count: { select: { payments: true } },
    },
  });
  const facts: SubscriptionFact[] = subs.map((s) => ({
    plan: s.plan,
    billingCycle: s.billingCycle,
    priceApplied: s.priceApplied,
    status: s.status,
  }));

  const since30 = new Date(now.getTime() - 30 * DAY);
  const terminatedLast30Days = subs.filter((s) => s.status === "RESILIE" && s.updatedAt >= since30).length;
  const activePaying = subs.filter((s) => s.status === "ACTIF").length;
  const in7 = new Date(now.getTime() + 7 * DAY);
  const trialsExpiringSoon = subs.filter((s) => s.status === "ESSAI" && s.trialEndDate && s.trialEndDate >= now && s.trialEndDate <= in7).length;

  const payments12 = await prisma.payment.aggregate({
    where: { paidAt: { gte: new Date(now.getTime() - 365 * DAY) } },
    _sum: { amount: true },
  });

  return {
    mrr: computeMrr(facts),
    arr: computeArr(facts),
    mrrByPlan: mrrByPlan(facts),
    pendingMonthly: pendingMonthly(facts),
    collectedLast12Months: payments12._sum.amount ?? 0,
    conversionRate: trialConversionRate(subs.map((s) => ({ hasPayment: s._count.payments > 0, status: s.status }))),
    churnRate: monthlyChurnRate({ activePaying, terminatedLast30Days }),
    activePaying,
    trials: subs.filter((s) => s.status === "ESSAI").length,
    suspended: subs.filter((s) => s.status === "SUSPENDU").length,
    trialsExpiringSoon,
  };
}

/**
 * Santé des clients : entreprises sans pointage depuis plus de 3 jours
 * (jours calendaires) et entreprises dont l'abonnement est impayé.
 */
export async function loadClientHealth(now: Date = new Date()) {
  const cutoff = new Date(now.getTime() - INACTIVITY_DAYS * DAY);
  const orgs = await prisma.organization.findMany({
    where: REAL_ORG,
    select: {
      id: true,
      name: true,
      createdAt: true,
      contactPhone: true,
      contactEmail: true,
      users: { where: { role: "ADMIN" }, take: 1, select: { phone: true, email: true } },
      subscription: { select: { status: true, priceApplied: true, billingCycle: true } },
      attendances: { orderBy: { timestamp: "desc" }, take: 1, select: { timestamp: true } },
    },
    take: 500,
  });

  const inactive = orgs
    .filter((o) => {
      const last = o.attendances[0]?.timestamp ?? null;
      const lastOk = last ? last >= cutoff : o.createdAt >= cutoff;
      return !lastOk;
    })
    .map((o) => ({
      id: o.id,
      name: o.name,
      lastPunch: o.attendances[0]?.timestamp ?? null,
      ...relanceContact(o),
    }));

  const unpaid = orgs
    .filter((o) => o.subscription?.status === "IMPAYE")
    .map((o) => ({ id: o.id, name: o.name, ...relanceContact(o) }));

  return { inactive, unpaid };
}

/** Entonnoir d'activation : où chaque entreprise s'arrête. « Admin connecté » n'est pas tracé. */
export async function loadFunnel() {
  const orgs = await prisma.organization.findMany({
    where: REAL_ORG,
    select: {
      id: true,
      name: true,
      _count: { select: { sites: true, employees: true } },
      attendances: { take: 1, select: { id: true } },
    },
    take: 500,
  });

  const items = orgs.map((o) => {
    const done: Record<FunnelStep, boolean> = {
      invitation: true,
      site: o._count.sites > 0,
      employee: o._count.employees > 0,
      punch: o.attendances.length > 0,
    };
    return { id: o.id, name: o.name, done, blockedAt: firstBlockedStep(done) };
  });

  return { counts: funnelCounts(items.map((i) => i.done)), total: items.length, blocked: items.filter((i) => i.blockedAt) };
}

function safeDecrypt(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    return decryptDataUrl(value);
  } catch {
    return null;
  }
}

/**
 * Coordonnées de relance : celles de l'entreprise, sinon celles de son administrateur.
 * Utilisées uniquement pour les liens de relance (WhatsApp, e-mail), jamais affichées en clair.
 */
export function relanceContact(o: {
  contactPhone: string | null;
  contactEmail: string | null;
  users?: { phone: string | null; email: string | null }[];
}): { contactPhone: string | null; contactEmail: string | null } {
  const admin = o.users?.[0];
  return {
    contactPhone: o.contactPhone ?? safeDecrypt(admin?.phone) ?? null,
    contactEmail: o.contactEmail ?? safeDecrypt(admin?.email) ?? null,
  };
}
