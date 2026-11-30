/**
 * Score de santé d'une entreprise cliente (lot 5). Fonction pure : chaque
 * composante est ramenée à 0-100, puis pondérée. Donnée absente = 50 (neutre).
 */

export type ClientComponents = {
  /** Part des employés actifs ayant pointé sur 7 jours (%). */
  coverage: number | null;
  /** Pointages de la semaine écoulée ÷ moyenne des 4 semaines précédentes (%). */
  regularity: number | null;
  /** Jours depuis la dernière connexion d'un admin ou d'un responsable. */
  daysSinceAdminLogin: number | null;
  /** État de paiement : "ok", "essai", "retard", "aucun". */
  payment: "ok" | "essai" | "retard" | "aucun";
  /** Incidents techniques subis sur 30 jours. */
  incidents30: number;
  /** Ancienneté en jours. */
  ageDays: number;
};

export const DEFAULT_CLIENT_WEIGHTS = { coverage: 30, regularity: 25, admin: 15, payment: 15, incidents: 10, age: 5 } as const;
export type ClientWeights = typeof DEFAULT_CLIENT_WEIGHTS;
export type ClientStatus = "vert" | "orange" | "rouge";

const clamp = (n: number) => Math.min(100, Math.max(0, n));

export function clientScores(c: ClientComponents): Record<keyof ClientWeights, number> {
  const admin = c.daysSinceAdminLogin === null ? 20 : c.daysSinceAdminLogin <= 7 ? 100 : c.daysSinceAdminLogin <= 14 ? 60 : 20;
  const payment = c.payment === "ok" ? 100 : c.payment === "essai" ? 70 : c.payment === "aucun" ? 70 : 0;
  const age = c.ageDays < 30 ? 40 : c.ageDays < 90 ? 70 : 100;
  return {
    coverage: c.coverage === null ? 50 : clamp(c.coverage),
    regularity: c.regularity === null ? 50 : clamp(c.regularity),
    admin,
    payment,
    incidents: clamp(100 - 15 * c.incidents30),
    age,
  };
}

/** Statut : vert à 70 et plus, orange de 40 à 69, rouge sous 40. */
export function clientStatus(score: number): ClientStatus {
  if (score >= 70) return "vert";
  if (score >= 40) return "orange";
  return "rouge";
}

export function computeClientHealth(c: ClientComponents, weights: ClientWeights = DEFAULT_CLIENT_WEIGHTS) {
  const scores = clientScores(c);
  const total = (Object.keys(weights) as (keyof ClientWeights)[]).reduce((s, k) => s + weights[k], 0);
  const weighted = (Object.keys(weights) as (keyof ClientWeights)[]).reduce((s, k) => s + (scores[k] * weights[k]) / total, 0);
  const score = Math.round(weighted);
  return { score, status: clientStatus(score), scores };
}

/** Régularité : ratio de la dernière semaine sur la moyenne des 4 semaines précédentes, plafonné à 100 %. */
export function regularityPct(lastWeek: number, previousWeeks: number[]): number | null {
  const avg = previousWeeks.length ? previousWeeks.reduce((s, n) => s + n, 0) / previousWeeks.length : 0;
  if (avg === 0) return null;
  return Math.min(100, Math.round((lastWeek / avg) * 100));
}
