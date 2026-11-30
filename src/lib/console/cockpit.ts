/**
 * Cockpit fondateur (lot 4) : score de santé de la plateforme, évolutions,
 * projection des objectifs. Fonctions pures.
 */

export type HealthComponents = {
  /** Croissance du MRR sur 30 jours, en pourcentage (ex. 12.5). */
  mrrGrowthPct: number | null;
  /** Rétention mensuelle, en pourcentage (100 - désabonnement). */
  retentionPct: number | null;
  /** Taux d'encaissement : encaissé ÷ (encaissé + en attente), en pourcentage. */
  collectionPct: number | null;
  /** Entreprises ayant pointé ÷ entreprises réelles, en pourcentage. */
  activationPct: number | null;
  /** Incidents critiques non résolus. */
  criticalIncidents: number;
};

export const DEFAULT_HEALTH_WEIGHTS = { growth: 25, retention: 25, collection: 20, activation: 20, incidents: 10 } as const;
export type HealthWeights = typeof DEFAULT_HEALTH_WEIGHTS;

const clamp = (n: number, min = 0, max = 100) => Math.min(max, Math.max(min, n));

/** Chaque composante est ramenée à 0-100. Une donnée absente compte pour 50 (neutre), jamais pour 0 ni 100. */
export function componentScores(c: HealthComponents): Record<keyof HealthWeights, number> {
  return {
    growth: c.mrrGrowthPct === null ? 50 : clamp(50 + c.mrrGrowthPct * 2),
    retention: c.retentionPct === null ? 50 : clamp(c.retentionPct),
    collection: c.collectionPct === null ? 50 : clamp(c.collectionPct),
    activation: c.activationPct === null ? 50 : clamp(c.activationPct),
    incidents: clamp(100 - 20 * c.criticalIncidents),
  };
}

/** Score de santé 0-100 : moyenne pondérée. Renvoie aussi le détail pour l'affichage au clic. */
export function computeHealthScore(c: HealthComponents, weights: HealthWeights = DEFAULT_HEALTH_WEIGHTS) {
  const scores = componentScores(c);
  const total = (Object.keys(weights) as (keyof HealthWeights)[]).reduce((s, k) => s + weights[k], 0);
  const weighted = (Object.keys(weights) as (keyof HealthWeights)[]).reduce((s, k) => s + (scores[k] * weights[k]) / total, 0);
  return { score: Math.round(weighted), scores, weights };
}

/** Évolution en pourcentage entre deux valeurs. Null si la référence est absente ou nulle. */
export function changePct(current: number, previous: number | null): number | null {
  if (previous === null || previous === 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

/** Projection de fin de mois au rythme actuel, et pourcentage atteint de l'objectif. */
export function goalProgress(current: number, target: number, dayOfMonth: number, daysInMonth: number) {
  const projected = dayOfMonth > 0 ? Math.round((current / dayOfMonth) * daysInMonth) : current;
  return {
    percent: target > 0 ? Math.min(999, Math.round((current / target) * 100)) : 0,
    projected,
    onTrack: target > 0 ? projected >= target : true,
  };
}

/** Tranche de 15 minutes (0 à 95) d'un instant. */
export function quarterOfDay(date: Date): number {
  return Math.floor((date.getUTCHours() * 60 + date.getUTCMinutes()) / 15);
}
