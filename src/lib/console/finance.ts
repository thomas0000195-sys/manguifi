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
