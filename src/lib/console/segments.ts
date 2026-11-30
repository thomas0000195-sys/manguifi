/**
 * Segments et cohortes (lot 5). Fonctions pures : elles reçoivent des faits
 * déjà lus, et ne touchent pas à la base.
 */

export type CompanyFact = {
  id: string;
  createdAt: Date;
  /** Mois (AAAA-MM) où l'entreprise a eu au moins un pointage. */
  activeMonths: string[];
};

export function monthOf(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Ajoute n mois à un libellé AAAA-MM. */
export function addMonths(key: string, n: number): string {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return monthOf(d);
}

/**
 * Rétention par cohorte mensuelle d'inscription : part des entreprises inscrites
 * le mois donné qui ont pointé au mois M+k. Une cohorte sans assez de recul pour
 * M+k renvoie null (pas de valeur inventée). Cohortes de moins de 5 entreprises : null.
 */
export function retentionByCohort(companies: CompanyFact[], nowMonth: string, offsets = [1, 3, 6, 12], minSize = 5) {
  const byCohort = new Map<string, CompanyFact[]>();
  for (const c of companies) {
    const k = monthOf(c.createdAt);
    byCohort.set(k, [...(byCohort.get(k) ?? []), c]);
  }
  return [...byCohort.entries()].sort().map(([cohort, members]) => {
    const values = offsets.map((k) => {
      const target = addMonths(cohort, k);
      if (target > nowMonth) return null;
      if (members.length < minSize) return null;
      const active = members.filter((m) => m.activeMonths.includes(target)).length;
      return Math.round((active / members.length) * 100);
    });
    return { cohort, size: members.length, values };
  });
}

/** Ratio comptes fantômes : employés créés pour lesquels aucun pointage n'a eu lieu sur 30 jours. Null sans effectif suffisant. */
export function ghostRatio(createdEmployees: number, pointedEmployees30: number): number | null {
  if (createdEmployees < 5) return null;
  return Math.round((1 - pointedEmployees30 / createdEmployees) * 100);
}

/** Potentiel de montée en gamme : revenu mensuel supplémentaire si la formule suivante est prise. */
export function upgradePotential(currentPrice: number, nextPrice: number | null): number | null {
  if (nextPrice === null) return null;
  return Math.max(0, nextPrice - currentPrice);
}

/** Taux de conversion essai → payant et revenu moyen par secteur. */
export function sectorSummary(rows: { sector: string | null; paying: boolean; trialEnded: boolean; converted: boolean; mrr: number; employees: number }[]) {
  const groups = new Map<string, typeof rows>();
  for (const r of rows) {
    const k = r.sector && r.sector.trim() ? r.sector.trim().toLowerCase() : "non renseigné";
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  return [...groups.entries()].map(([sector, items]) => {
    const ended = items.filter((i) => i.trialEnded);
    const payers = items.filter((i) => i.paying);
    return {
      sector,
      companies: items.length,
      conversionPct: ended.length ? Math.round((ended.filter((i) => i.converted).length / ended.length) * 100) : null,
      avgMrr: payers.length ? Math.round(payers.reduce((s, i) => s + i.mrr, 0) / payers.length) : null,
      avgEmployees: items.length ? Math.round(items.reduce((s, i) => s + i.employees, 0) / items.length) : null,
    };
  }).sort((a, b) => b.companies - a.companies);
}

/** Score NPS : pourcentage de promoteurs (9-10) moins pourcentage de détracteurs (0-6). Null sans réponse. */
export function npsScore(scores: number[]): number | null {
  if (scores.length === 0) return null;
  const promoters = scores.filter((s) => s >= 9).length;
  const detractors = scores.filter((s) => s <= 6).length;
  return Math.round(((promoters - detractors) / scores.length) * 100);
}
