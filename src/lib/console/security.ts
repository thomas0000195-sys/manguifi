/**
 * Règles de sécurité et de fraude agrégées (lot 6). Fonctions pures : aucune
 * donnée individuelle n'est affichée, seulement des compteurs par entreprise.
 */

export type PunchFact = { orgId: string; employeeId: string; deviceFingerprint: string | null; latitude: number | null; longitude: number | null; timestamp: Date };

export type CompanyFraud = { orgId: string; sharedDevices: number; samePositionGroups: number; bursts: number; level: "faible" | "moyen" | "élevé" };

/** Quatre indicateurs, calculés par entreprise sur 30 jours. */
export function fraudByCompany(punches: PunchFact[]): CompanyFraud[] {
  const byOrg = new Map<string, PunchFact[]>();
  for (const p of punches) byOrg.set(p.orgId, [...(byOrg.get(p.orgId) ?? []), p]);
  return [...byOrg.entries()].map(([orgId, rows]) => {
    // Un même appareil utilisé par au moins deux employés différents.
    const devices = new Map<string, Set<string>>();
    for (const r of rows) if (r.deviceFingerprint) devices.set(r.deviceFingerprint, (devices.get(r.deviceFingerprint) ?? new Set()).add(r.employeeId));
    const sharedDevices = [...devices.values()].filter((s) => s.size >= 2).length;

    // Positions identiques au mètre près (5 décimales) chez au moins trois employés différents.
    const positions = new Map<string, Set<string>>();
    for (const r of rows) {
      if (r.latitude === null || r.longitude === null) continue;
      const key = `${r.latitude.toFixed(5)},${r.longitude.toFixed(5)}`;
      positions.set(key, (positions.get(key) ?? new Set()).add(r.employeeId));
    }
    const samePositionGroups = [...positions.values()].filter((s) => s.size >= 3).length;

    // Pointages en série : deux pointages du même employé à moins de 10 secondes d'intervalle.
    const perEmployee = new Map<string, number[]>();
    for (const r of rows) perEmployee.set(r.employeeId, [...(perEmployee.get(r.employeeId) ?? []), r.timestamp.getTime()]);
    let bursts = 0;
    for (const times of perEmployee.values()) {
      const sorted = [...times].sort((a, b) => a - b);
      for (let i = 1; i < sorted.length; i++) if (sorted[i] - sorted[i - 1] < 10_000) bursts++;
    }

    const score = sharedDevices * 2 + samePositionGroups * 2 + Math.min(bursts, 10) * 0.5;
    const level: CompanyFraud["level"] = score >= 6 ? "élevé" : score >= 2 ? "moyen" : "faible";
    return { orgId, sharedDevices, samePositionGroups, bursts, level };
  }).sort((a, b) => (b.level === a.level ? 0 : a.level === "élevé" ? -1 : b.level === "élevé" ? 1 : a.level === "moyen" ? -1 : 1));
}
