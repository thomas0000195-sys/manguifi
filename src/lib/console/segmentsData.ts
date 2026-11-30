import { prisma } from "@/lib/prisma";
import { retentionByCohort, ghostRatio, upgradePotential, sectorSummary, monthOf, type CompanyFact } from "./segments";
import { PLAN_CODES, PLANS } from "./pricing";
import { monthlyEquivalent } from "./finance";

const DAY = 24 * 60 * 60 * 1000;
const REAL_ORG = { isDemo: false, deletedAt: null, users: { none: { role: "SUPER_ADMIN" as const } } };

/** Segments et cohortes de la plateforme. Agrégats seulement, aucune donnée individuelle. */
export async function loadSegments(now: Date = new Date()) {
  const since13 = new Date(now.getTime() - 400 * DAY);
  const since30 = new Date(now.getTime() - 30 * DAY);
  const [orgs, punches, employees, pointed30] = await Promise.all([
    prisma.organization.findMany({
      where: REAL_ORG,
      select: {
        id: true,
        name: true,
        createdAt: true,
        sector: true,
        subscription: { select: { plan: true, status: true, priceApplied: true, billingCycle: true, _count: { select: { payments: true } } } },
      },
    }),
    prisma.attendance.findMany({ where: { timestamp: { gte: since13 }, org: REAL_ORG }, select: { orgId: true, timestamp: true } }),
    prisma.employee.groupBy({ by: ["orgId"], where: { status: "ACTIF", org: REAL_ORG }, _count: { _all: true } }),
    prisma.attendance.findMany({ where: { timestamp: { gte: since30 }, org: REAL_ORG }, distinct: ["employeeId"], select: { orgId: true } }),
  ]);

  // Mois d'activité par entreprise (au moins un pointage dans le mois).
  const activeMonthsByOrg = new Map<string, Set<string>>();
  for (const p of punches) {
    const set = activeMonthsByOrg.get(p.orgId) ?? new Set<string>();
    set.add(monthOf(p.timestamp));
    activeMonthsByOrg.set(p.orgId, set);
  }
  const companyFacts: CompanyFact[] = orgs.map((o) => ({ id: o.id, createdAt: o.createdAt, activeMonths: [...(activeMonthsByOrg.get(o.id) ?? [])] }));
  const nowMonth = monthOf(now);
  const cohorts = retentionByCohort(companyFacts, nowMonth);

  // Comptes fantômes : employés créés contre employés ayant pointé sur 30 jours.
  const employeesOf = new Map(employees.map((e) => [e.orgId, e._count._all]));
  const pointedOf = new Map<string, number>();
  for (const p of pointed30) pointedOf.set(p.orgId, (pointedOf.get(p.orgId) ?? 0) + 1);
  const ghosts = orgs
    .map((o) => ({ id: o.id, name: o.name, created: employeesOf.get(o.id) ?? 0, ratio: ghostRatio(employeesOf.get(o.id) ?? 0, pointedOf.get(o.id) ?? 0) }))
    .filter((g) => g.ratio !== null && g.ratio >= 50)
    .sort((a, b) => (b.ratio ?? 0) - (a.ratio ?? 0))
    .slice(0, 10);

  // Montée en gamme : clients actifs à 80 % ou plus de leur limite d'employés.
  const upgrades = orgs.flatMap((o) => {
    const sub = o.subscription;
    if (!sub || sub.status !== "ACTIF" || sub.plan === "ENTREPRISE") return [];
    const def = PLANS[sub.plan];
    const count = employeesOf.get(o.id) ?? 0;
    if (!def.maxEmployees || count < def.maxEmployees * 0.8) return [];
    const next = PLAN_CODES[PLAN_CODES.indexOf(sub.plan) + 1] ?? null;
    const nextPrice = next ? PLANS[next].monthlyPrice : null;
    const current = monthlyEquivalent(sub.priceApplied, sub.billingCycle === "ANNUEL" ? "ANNUELLE" : "MENSUELLE");
    return [{ id: o.id, name: o.name, plan: sub.plan, next, extraMonthly: upgradePotential(current, nextPrice) }];
  });

  // Secteurs : une entreprise est « convertie » si elle a payé au moins une fois.
  const sectors = sectorSummary(orgs.map((o) => {
    const sub = o.subscription;
    const hasPaid = (sub?._count.payments ?? 0) > 0;
    const trialEnded = !!sub && (sub.status === "EXPIRE" || hasPaid);
    const monthly = sub ? monthlyEquivalent(sub.priceApplied, sub.billingCycle === "ANNUEL" ? "ANNUELLE" : "MENSUELLE") : 0;
    return {
      sector: o.sector,
      paying: sub?.status === "ACTIF",
      trialEnded,
      converted: hasPaid,
      mrr: sub?.status === "ACTIF" ? monthly : 0,
      employees: employeesOf.get(o.id) ?? 0,
    };
  }));

  return { cohorts, ghosts, upgrades, sectors, nowMonth };
}
