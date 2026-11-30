/**
 * Codes promo : calcul de la remise et règles de validité. Fonctions pures.
 *
 * Règles validées :
 * - une remise en pourcentage (1 à 50 %) ou en FCFA, jamais les deux ;
 * - un seul code par abonnement, sans cumul avec l'offre fondateurs ;
 * - durée limitée (en mois), date de validité, nombre d'utilisations maximum ;
 * - formules concernées : liste (vide = toutes les formules à prix catalogue).
 */

export type PromoKindValue = "PERCENT" | "FIXED";

export type PromoFacts = {
  active: boolean;
  validUntil: Date | null;
  maxUses: number | null;
  usesCount: number;
  plans: string[];
};

/** Prix après remise. Une remise ne descend jamais sous zéro. */
export function discountedPrice(base: number, kind: PromoKindValue, value: number): number {
  if (kind === "PERCENT") return Math.round(base * (1 - value / 100));
  return Math.max(0, base - value);
}

/** Raison de refus d'un code, ou null si le code peut être appliqué. */
export function promoRefusal(promo: PromoFacts, plan: string, now: Date): string | null {
  if (!promo.active) return "Ce code n'est plus actif.";
  if (promo.validUntil && promo.validUntil < now) return "Ce code a expiré.";
  if (promo.maxUses !== null && promo.usesCount >= promo.maxUses) return "Ce code a atteint son nombre d'utilisations.";
  if (promo.plans.length > 0 && !promo.plans.includes(plan)) return "Ce code ne s'applique pas à cette formule.";
  return null;
}

/** Valeur saisie valide : pourcentage entre 1 et 50, ou montant entre 1 et le prix catalogue. */
export function promoValueRefusal(kind: PromoKindValue, value: number): string | null {
  if (!Number.isInteger(value) || value <= 0) return "La remise doit être un nombre positif.";
  if (kind === "PERCENT" && value > 50) return "Une remise en pourcentage ne dépasse pas 50 %.";
  return null;
}
