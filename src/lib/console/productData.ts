import { prisma } from "@/lib/prisma";

const DAY = 24 * 60 * 60 * 1000;
const REAL_ORG = { isDemo: false, deletedAt: null, users: { none: { role: "SUPER_ADMIN" as const } } };

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

/** Analyse produit : usage, activation, imports, plateformes. Agrégats uniquement. */
export async function loadProductAnalytics(now: Date = new Date()) {
  const since30 = new Date(now.getTime() - 30 * DAY);
  const [orgs, sites, employees, punches, events, csvEvents, platforms] = await Promise.all([
    prisma.organization.findMany({ where: REAL_ORG, select: { id: true, createdAt: true } }),
    prisma.site.groupBy({ by: ["orgId"], where: { org: REAL_ORG }, _min: { createdAt: true } }),
    prisma.employee.groupBy({ by: ["orgId"], where: { org: REAL_ORG }, _min: { createdAt: true } }),
    prisma.attendance.groupBy({ by: ["orgId"], where: { org: REAL_ORG }, _min: { timestamp: true } }),
    prisma.productEvent.findMany({ where: { createdAt: { gte: since30 } }, select: { companyId: true, eventName: true } }),
    prisma.productEvent.findMany({ where: { eventName: "csv_import", createdAt: { gte: since30 } }, select: { metadata: true } }),
    prisma.productEvent.groupBy({ by: ["platform"], where: { createdAt: { gte: since30 } }, _count: { _all: true } }),
  ]);

  const total = orgs.length;
  const usage = (["site_created", "employee_created", "csv_import", "punch_recorded"] as const).map((name) => {
    const companies = new Set(events.filter((e) => e.eventName === name && e.companyId).map((e) => e.companyId as string)).size;
    return { name, companies, percent: total ? Math.round((companies / total) * 100) : null };
  });

  const minOf = (rows: { orgId: string; _min: Record<string, Date | null> }[], key: string) => new Map(rows.map((r) => [r.orgId, r._min[key]]));
  const siteMin = minOf(sites, "createdAt");
  const empMin = minOf(employees, "createdAt");
  const punchMin = minOf(punches, "timestamp");
  const days = (from: Date, to: Date | null | undefined) => (to ? Math.round((to.getTime() - from.getTime()) / DAY) : null);
  const activation = {
    premierSite: median(orgs.map((o) => days(o.createdAt, siteMin.get(o.id))).filter((d): d is number => d !== null)),
    premierEmploye: median(orgs.map((o) => days(o.createdAt, empMin.get(o.id))).filter((d): d is number => d !== null)),
    premierPointage: median(orgs.map((o) => days(o.createdAt, punchMin.get(o.id))).filter((d): d is number => d !== null)),
  };

  const rejectedFiles = csvEvents.filter((e) => ((e.metadata as { rejected?: number } | null)?.rejected ?? 0) > 0).length;
  const rejectedRows = csvEvents.reduce((s, e) => s + ((e.metadata as { rejected?: number } | null)?.rejected ?? 0), 0);

  return {
    total,
    usage,
    activation,
    csv: { imports: csvEvents.length, filesWithRejects: rejectedFiles, rejectedRows },
    platforms: platforms.map((p) => ({ platform: p.platform ?? "inconnu", count: p._count._all })),
  };
}
