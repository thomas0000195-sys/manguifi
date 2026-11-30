/**
 * Indicateurs business de la console. Fonctions pures : elles reçoivent des
 * faits déjà lus en base et renvoient des chiffres. Les définitions sont
 * écrites ici, une seule fois.
 */

import { PLAN_CODES, type PlanCodeValue } from "./pricing";

export type SubscriptionFact = {
  plan: PlanCodeValue;
  billingCycle: "MENSUEL" | "ANNUEL";
  priceApplied: number;
  status: "ESSAI" | "ACTIF" | "IMPAYE" | "SUSPENDU" | "RESILIE" | "EXPIRE";
};

/** Montant mensuel équivalent : un abonnement annuel vaut son prix divisé par 12. */
export function monthlyEquivalent(sub: Pick<SubscriptionFact, "billingCycle" | "priceApplied">): number {
  return sub.billingCycle === "ANNUEL" ? Math.round(sub.priceApplied / 12) : sub.priceApplied;
}

/** MRR : revenu mensuel récurrent des abonnements actifs et payés. */
export function computeMrr(subs: SubscriptionFact[]): number {
  return subs.filter((s) => s.status === "ACTIF").reduce((sum, s) => sum + monthlyEquivalent(s), 0);
}

/** ARR : douze fois le MRR. */
export function computeArr(subs: SubscriptionFact[]): number {
  return computeMrr(subs) * 12;
}

/** MRR par formule, dans l'ordre de la grille. */
export function mrrByPlan(subs: SubscriptionFact[]): { plan: PlanCodeValue; mrr: number; companies: number }[] {
  return PLAN_CODES.map((plan) => {
    const active = subs.filter((s) => s.plan === plan && s.status === "ACTIF");
    return { plan, mrr: active.reduce((sum, s) => sum + monthlyEquivalent(s), 0), companies: active.length };
  });
}

/** Montant mensuel en attente : abonnements impayés, à relancer. */
export function pendingMonthly(subs: SubscriptionFact[]): number {
  return subs.filter((s) => s.status === "IMPAYE").reduce((sum, s) => sum + monthlyEquivalent(s), 0);
}

/**
 * Taux de conversion essai → payant. Dénominateur : les entreprises dont
 * l'essai est terminé (elles ont payé, ou leur statut est EXPIRE).
 * Numérateur : celles qui ont payé au moins une fois.
 */
export function trialConversionRate(facts: { hasPayment: boolean; status: SubscriptionFact["status"] }[]): number {
  const ended = facts.filter((f) => f.hasPayment || f.status === "EXPIRE");
  if (ended.length === 0) return 0;
  return ended.filter((f) => f.hasPayment).length / ended.length;
}

/**
 * Taux de désabonnement mensuel : résiliations sur les 30 derniers jours,
 * rapportées aux abonnements payants (actifs ou résiliés récemment).
 */
export function monthlyChurnRate(input: { activePaying: number; terminatedLast30Days: number }): number {
  const base = input.activePaying + input.terminatedLast30Days;
  if (base === 0) return 0;
  return input.terminatedLast30Days / base;
}

/**
 * Entonnoir d'activation d'une entreprise : première étape non franchie.
 * « Admin connecté » n'est pas encore tracé : il n'entre pas dans le calcul.
 */
export type FunnelStep = "invitation" | "site" | "employee" | "punch";
export const FUNNEL_STEPS: FunnelStep[] = ["invitation", "site", "employee", "punch"];

export function firstBlockedStep(done: Record<FunnelStep, boolean>): FunnelStep | null {
  return FUNNEL_STEPS.find((step) => !done[step]) ?? null;
}

/** Nombre d'entreprises ayant franchi chaque étape. */
export function funnelCounts(items: Record<FunnelStep, boolean>[]): Record<FunnelStep, number> {
  const counts: Record<FunnelStep, number> = { invitation: 0, site: 0, employee: 0, punch: 0 };
  for (const item of items) {
    for (const step of FUNNEL_STEPS) if (item[step]) counts[step]++;
  }
  return counts;
}

/**
 * Lien WhatsApp de relance. Un numéro sénégalais à 9 chiffres reçoit l'indicatif
 * 221. Renvoie null si le numéro est absent ou inexploitable.
 */
export function whatsappRelanceLink(phone: string | null, message: string): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, "");
  if (digits.length === 9) digits = `221${digits}`;
  if (digits.length < 8) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
