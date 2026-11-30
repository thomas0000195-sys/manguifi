/**
 * Baromètre de la ponctualité (lot 6.4). Fonction pure : agrège des jours
 * travaillés déjà calculés. Aucun groupe de moins de 5 entreprises n'est publié.
 */

export type WorkedDay = { orgId: string; sector: string | null; weekday: number; hour: number; month: string; late: boolean };

export const MIN_COMPANIES = 5;

export type Rate = { key: string; rate: number | null; days: number; companies: number };

function rates(rows: WorkedDay[], keyOf: (r: WorkedDay) => string): Rate[] {
  const groups = new Map<string, { days: number; late: number; orgs: Set<string> }>();
  for (const r of rows) {
    const k = keyOf(r);
    const g = groups.get(k) ?? { days: 0, late: 0, orgs: new Set<string>() };
    g.days++;
    if (r.late) g.late++;
    g.orgs.add(r.orgId);
    groups.set(k, g);
  }
  return [...groups.entries()].sort().map(([key, g]) => {
    const enough = g.orgs.size >= MIN_COMPANIES;
    return { key, rate: enough ? Math.round(((g.days - g.late) / g.days) * 1000) / 10 : null, days: g.days, companies: g.orgs.size };
  });
}

/** Taux de ponctualité (jours à l'heure ÷ jours travaillés), par secteur, jour, tranche horaire et mois. */
export function punctualityBarometer(rows: WorkedDay[]) {
  const WEEKDAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
  return {
    total: rates(rows, () => "ensemble"),
    bySector: rates(rows, (r) => (r.sector && r.sector.trim() ? r.sector.trim().toLowerCase() : "non renseigné")),
    byWeekday: rates(rows, (r) => WEEKDAYS[r.weekday]),
    byHour: rates(rows, (r) => `${String(r.hour).padStart(2, "0")} h`),
    byMonth: rates(rows, (r) => r.month),
  };
}

/** Écart du lundi par rapport à la moyenne, en points de pourcentage (null sans donnée publiable). */
export function mondayGap(byWeekday: Rate[], overall: Rate[]): number | null {
  const monday = byWeekday.find((r) => r.key === "lundi")?.rate;
  const avg = overall[0]?.rate;
  if (monday === null || monday === undefined || avg === null || avg === undefined) return null;
  return Math.round((monday - avg) * 10) / 10;
}
