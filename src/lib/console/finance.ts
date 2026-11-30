/**
 * Calculs financiers de la plateforme (lot 4). Fonctions pures : une seule
 * définition de chaque règle, réutilisée par le cockpit, le compte de résultat
 * et les exports.
 */

export const EXPENSE_CATEGORIES = [
  "HEBERGEMENT", "BASE_DE_DONNEES", "EMAIL", "MESSAGERIE", "DOMAINE",
  "STORES", "PAIEMENT", "MARKETING", "JURIDIQUE", "AUTRE",
] as const;
export type ExpenseCategoryValue = (typeof EXPENSE_CATEGORIES)[number];

export type CurrencyValue = "XOF" | "EUR" | "USD";
export type FrequencyValue = "MENSUELLE" | "ANNUELLE" | "PONCTUELLE";

/** Taux de change par défaut vers le FCFA. EUR est fixe (parité officielle). USD est paramétrable. */
export const DEFAULT_FX: Record<CurrencyValue, number> = { XOF: 1, EUR: 655.957, USD: 600 };

/** Postes à saisir, pré-remplis à 0 FCFA. */
export const SUGGESTED_EXPENSES: { label: string; category: ExpenseCategoryValue; frequency: FrequencyValue; currency: CurrencyValue }[] = [
  { label: "Vercel", category: "HEBERGEMENT", frequency: "MENSUELLE", currency: "USD" },
  { label: "Neon (base de données)", category: "BASE_DE_DONNEES", frequency: "MENSUELLE", currency: "USD" },
  { label: "Resend (e-mail)", category: "EMAIL", frequency: "MENSUELLE", currency: "USD" },
  { label: "Meta WhatsApp", category: "MESSAGERIE", frequency: "MENSUELLE", currency: "USD" },
  { label: "LWS (domaine et e-mail)", category: "DOMAINE", frequency: "ANNUELLE", currency: "XOF" },
  { label: "Apple Developer", category: "STORES", frequency: "ANNUELLE", currency: "USD" },
  { label: "Google Play", category: "STORES", frequency: "PONCTUELLE", currency: "USD" },
  { label: "PayDunya (commissions)", category: "PAIEMENT", frequency: "MENSUELLE", currency: "XOF" },
  { label: "Bitwarden", category: "AUTRE", frequency: "ANNUELLE", currency: "USD" },
];

/** Montant en FCFA à partir du montant d'origine et de la devise. */
export function toFcfa(amountOrigin: number, currency: CurrencyValue, rates: Record<CurrencyValue, number> = DEFAULT_FX): number {
  return Math.round(amountOrigin * rates[currency]);
}

/** Coût mensuel équivalent : une charge annuelle se répartit sur douze mois ; une charge ponctuelle n'entre pas dans le rythme mensuel. */
export function monthlyEquivalent(amountFcfa: number, frequency: FrequencyValue): number {
  if (frequency === "MENSUELLE") return amountFcfa;
  if (frequency === "ANNUELLE") return Math.round(amountFcfa / 12);
  return 0;
}

/** Vrai si l'échéance tombe dans les 7 jours (alerte). */
export function isDueSoon(nextDueDate: Date | null, now: Date): boolean {
  if (!nextDueDate) return false;
  const diff = nextDueDate.getTime() - now.getTime();
  return diff >= 0 && diff <= 7 * 24 * 60 * 60 * 1000;
}

/** Prochaine échéance à partir d'une date de référence et de la fréquence. */
export function nextDue(from: Date, frequency: FrequencyValue): Date | null {
  if (frequency === "PONCTUELLE") return null;
  const d = new Date(from.getTime());
  d.setUTCMonth(d.getUTCMonth() + (frequency === "ANNUELLE" ? 12 : 1));
  return d;
}

/** Libellé de mois au format AAAA-MM, pour les objectifs. */
export function monthKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Projection de fin de mois : valeur actuelle ramenée au rythme du mois écoulé. */
export function projectMonthEnd(current: number, dayOfMonth: number, daysInMonth: number): number {
  if (dayOfMonth <= 0) return current;
  return Math.round((current / dayOfMonth) * daysInMonth);
}

// --- Rentabilité (lot 4, partie 4) ---

export type MonthRow = { month: string; revenue: number; expenses: number };

/** Résultat par mois et marge en pourcentage (null si pas de revenu). */
export function profitLoss(rows: MonthRow[]) {
  const out = rows.map((r) => ({ ...r, result: r.revenue - r.expenses, marginPct: r.revenue > 0 ? Math.round(((r.revenue - r.expenses) / r.revenue) * 1000) / 10 : null }));
  const totals = rows.reduce((t, r) => ({ revenue: t.revenue + r.revenue, expenses: t.expenses + r.expenses }), { revenue: 0, expenses: 0 });
  return { rows: out, totals: { ...totals, result: totals.revenue - totals.expenses } };
}

/** Trésorerie prévisionnelle : encaissements attendus moins charges planifiées, mois après mois. */
export function cashForecast(months: number, expectedRevenue: number, plannedExpenses: number, openingCash = 0) {
  const out: { month: number; inflow: number; outflow: number; balance: number }[] = [];
  let balance = openingCash;
  for (let m = 1; m <= months; m++) {
    balance += expectedRevenue - plannedExpenses;
    out.push({ month: m, inflow: expectedRevenue, outflow: plannedExpenses, balance });
  }
  return out;
}

/** Économie unitaire. Les ratios sans base (zéro client, zéro désabonnement) renvoient null. */
export function unitEconomics(input: { mrr: number; payingClients: number; churnRate: number; marketingExpenses: number; newPayingClients: number; grossMarginPct: number }) {
  const arpa = input.payingClients > 0 ? input.mrr / input.payingClients : null;
  const margin = input.grossMarginPct / 100;
  const ltv = arpa !== null && input.churnRate > 0 ? (arpa * margin) / input.churnRate : null;
  const cac = input.newPayingClients > 0 ? input.marketingExpenses / input.newPayingClients : null;
  const ratio = ltv !== null && cac !== null && cac > 0 ? ltv / cac : null;
  const payback = cac !== null && arpa !== null && arpa * margin > 0 ? cac / (arpa * margin) : null;
  return {
    arpa: arpa === null ? null : Math.round(arpa),
    ltv: ltv === null ? null : Math.round(ltv),
    cac: cac === null ? null : Math.round(cac),
    ltvCacRatio: ratio === null ? null : Math.round(ratio * 10) / 10,
    paybackMonths: payback === null ? null : Math.round(payback * 10) / 10,
  };
}

export type Scenario = "prudent" | "realiste" | "ambitieux";

/**
 * Prévision du MRR à 3, 6 et 12 mois. Taux mensuel = croissance observée
 * ajustée par scénario, moins le désabonnement. Prudent : croissance ÷ 2 et
 * désabonnement × 1,5. Ambitieux : croissance × 1,5 et désabonnement ÷ 2.
 */
export function forecastMrr(mrr: number, observedGrowthPct: number, churnRate: number, scenario: Scenario) {
  const g = observedGrowthPct / 100;
  const adj = scenario === "prudent" ? { g: g * 0.5, c: churnRate * 1.5 } : scenario === "ambitieux" ? { g: g * 1.5, c: churnRate * 0.5 } : { g, c: churnRate };
  const rate = adj.g - adj.c;
  const at = (n: number) => Math.round(mrr * Math.pow(1 + rate, n));
  return { m3: at(3), m6: at(6), m12: at(12), monthlyRatePct: Math.round(rate * 1000) / 10 };
}
