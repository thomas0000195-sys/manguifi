import { prisma } from "@/lib/prisma";
import { computeClientHealth, regularityPct, riskAlerts, type ClientComponents } from "./clientHealth";

import { decryptDataUrl } from "@/lib/crypto";

const DAY = 24 * 60 * 60 * 1000;
const safeDecrypt = (v: string | null | undefined): string | null => {
  if (!v) return null;
  try { return decryptDataUrl(v); } catch { return null; }
};
const REAL_ORG = { isDemo: false, deletedAt: null, users: { none: { role: "SUPER_ADMIN" as const } } };
const startOfUtcDay = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

/** Calcule et enregistre le score de santé de chaque entreprise réelle, pour le jour donné. */
export async function computeAllClientHealth(now: Date = new Date()) {
  const day = startOfUtcDay(now);
  const since5w = new Date(now.getTime() - 35 * DAY);
  const since7 = new Date(now.getTime() - 7 * DAY);
  const since30 = new Date(now.getTime() - 30 * DAY);

  const [orgs, employees, punches, users, subs, errors] = await Promise.all([
    prisma.organization.findMany({ where: REAL_ORG, select: { id: true, createdAt: true } }),
    prisma.employee.findMany({ where: { status: "ACTIF", org: REAL_ORG }, select: { orgId: true } }),
    prisma.attendance.findMany({ where: { timestamp: { gte: since5w }, org: REAL_ORG }, select: { orgId: true, employeeId: true, timestamp: true } }),
    prisma.user.findMany({ where: { role: { in: ["ADMIN", "RESPONSABLE"] }, org: REAL_ORG }, select: { orgId: true, lastLoginAt: true } }),
    prisma.subscription.findMany({ where: { org: REAL_ORG }, select: { orgId: true, status: true } }),
    prisma.errorLog.findMany({ where: { companyId: { not: null }, createdAt: { gte: since30 } }, select: { companyId: true } }),
  ]);

  const activeByOrg = new Map<string, number>();
  for (const e of employees) activeByOrg.set(e.orgId, (activeByOrg.get(e.orgId) ?? 0) + 1);

  const results = [];
  for (const org of orgs) {
    const mine = punches.filter((p) => p.orgId === org.id);
    const activeEmployees = activeByOrg.get(org.id) ?? 0;
    const pointedWeek = new Set(mine.filter((p) => p.timestamp >= since7).map((p) => p.employeeId)).size;
    const coverage = activeEmployees > 0 ? Math.round((pointedWeek / activeEmployees) * 100) : null;
    const weekCounts = [0, 1, 2, 3, 4].map((w) => mine.filter((p) => p.timestamp >= new Date(now.getTime() - (w + 1) * 7 * DAY) && p.timestamp < new Date(now.getTime() - w * 7 * DAY)).length);
    const regularity = regularityPct(weekCounts[0], weekCounts.slice(1));
    const lastAdmin = users.filter((u) => u.orgId === org.id).map((u) => u.lastLoginAt).filter((d): d is Date => !!d).sort((a, b) => b.getTime() - a.getTime())[0];
    const sub = subs.find((s) => s.orgId === org.id)?.status;
    const payment: ClientComponents["payment"] = !sub ? "aucun" : sub === "ACTIF" ? "ok" : sub === "ESSAI" ? "essai" : sub === "IMPAYE" || sub === "EXPIRE" ? "retard" : "retard";
    const components: ClientComponents = {
      coverage,
      regularity,
      daysSinceAdminLogin: lastAdmin ? Math.floor((now.getTime() - lastAdmin.getTime()) / DAY) : null,
      payment,
      incidents30: errors.filter((e) => e.companyId === org.id).length,
      ageDays: Math.floor((now.getTime() - org.createdAt.getTime()) / DAY),
    };
    const health = computeClientHealth(components);
    const data = { score: health.score, status: health.status, components: { ...components, scores: health.scores } };
    await prisma.companyHealthDaily.upsert({
      where: { orgId_day: { orgId: org.id, day } },
      create: { orgId: org.id, day, ...data },
      update: data,
    });
    results.push({ orgId: org.id, ...data });
  }
  return results;
}

/** Dernier score connu de chaque entreprise, les plus fragiles d'abord, avec le nom. */
export async function loadLatestClientHealth() {
  const latest = await prisma.companyHealthDaily.findMany({
    orderBy: { day: "desc" },
    take: 1000,
    select: { orgId: true, day: true, score: true, status: true },
  });
  const seen = new Map<string, (typeof latest)[number]>();
  for (const row of latest) if (!seen.has(row.orgId)) seen.set(row.orgId, row);
  const names = await prisma.organization.findMany({ where: { id: { in: [...seen.keys()] } }, select: { id: true, name: true } });
  const nameOf = new Map(names.map((n) => [n.id, n.name]));
  return [...seen.values()]
    .map((r) => ({ orgId: r.orgId, name: nameOf.get(r.orgId) ?? "—", score: r.score, status: r.status, day: r.day }))
    .sort((a, b) => a.score - b.score);
}

/** Historique de santé d'une entreprise (30 derniers jours), pour la courbe de la fiche. */
export async function loadClientHealthHistory(orgId: string, now: Date = new Date()) {
  return prisma.companyHealthDaily.findMany({
    where: { orgId, day: { gte: new Date(now.getTime() - 30 * DAY) } },
    orderBy: { day: "asc" },
    select: { day: true, score: true, status: true },
  });
}

/** Alertes de départ par entreprise, calculées à partir des données actuelles. */
export async function loadRiskAlerts(now: Date = new Date()) {
  const since14 = new Date(now.getTime() - 14 * DAY);
  const since28 = new Date(now.getTime() - 28 * DAY);
  const [orgs, subs, users, tickets, punches] = await Promise.all([
    prisma.organization.findMany({ where: REAL_ORG, select: { id: true, name: true, createdAt: true, contactPhone: true, contactEmail: true, users: { where: { role: "ADMIN" }, take: 1, select: { phone: true, email: true } } } }),
    prisma.subscription.findMany({ where: { org: REAL_ORG }, select: { orgId: true, status: true, currentPeriodEnd: true } }),
    prisma.user.findMany({ where: { role: { in: ["ADMIN", "RESPONSABLE"] }, org: REAL_ORG }, select: { orgId: true, lastLoginAt: true } }),
    prisma.ticket.findMany({ where: { status: { not: "CLOSED" }, org: REAL_ORG }, select: { orgId: true, createdAt: true } }),
    prisma.attendance.findMany({ where: { timestamp: { gte: since28 }, org: REAL_ORG }, select: { orgId: true, timestamp: true } }),
  ]);
  return orgs.map((o) => {
    const sub = subs.find((s) => s.orgId === o.id);
    const lastLogin = users.filter((u) => u.orgId === o.id).map((u) => u.lastLoginAt).filter((d): d is Date => !!d).sort((a, b) => b.getTime() - a.getTime())[0];
    const openTickets = tickets.filter((t) => t.orgId === o.id).map((t) => t.createdAt).sort((a, b) => a.getTime() - b.getTime());
    const mine = punches.filter((p) => p.orgId === o.id);
    const facts = {
      punchesRecent: mine.filter((p) => p.timestamp >= since14).length,
      punchesPrevious: mine.filter((p) => p.timestamp < since14).length,
      daysSinceAdminLogin: lastLogin ? Math.floor((now.getTime() - lastLogin.getTime()) / DAY) : null,
      paymentLateDays: sub && sub.status === "IMPAYE" && sub.currentPeriodEnd ? Math.max(0, Math.floor((now.getTime() - sub.currentPeriodEnd.getTime()) / DAY)) : 0,
      oldestOpenTicketDays: openTickets[0] ? Math.floor((now.getTime() - openTickets[0].getTime()) / DAY) : null,
      ageDays: Math.floor((now.getTime() - o.createdAt.getTime()) / DAY),
    };
    const alerts = riskAlerts(facts);
    const admin = o.users[0];
    return { orgId: o.id, name: o.name, alerts, phone: o.contactPhone ?? safeDecrypt(admin?.phone), email: o.contactEmail ?? safeDecrypt(admin?.email) };
  }).filter((r) => r.alerts.length > 0);
}
