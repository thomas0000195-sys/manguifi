import { prisma } from "@/lib/prisma";
import { decryptDataUrl } from "@/lib/crypto";
import { maskEmailAddress } from "@/lib/console/mask";
import { CURRENT_TERMS_VERSION } from "@/lib/terms";
import { fraudByCompany, type PunchFact } from "./security";

const DAY = 24 * 60 * 60 * 1000;
const REAL_ORG = { isDemo: false, deletedAt: null, users: { none: { role: "SUPER_ADMIN" as const } } };

export async function loadSecurity(now: Date = new Date()) {
  const since30 = new Date(now.getTime() - 30 * DAY);
  const [punches, orgs, logins, admins, retention] = await Promise.all([
    prisma.attendance.findMany({ where: { timestamp: { gte: since30 }, org: REAL_ORG }, select: { orgId: true, employeeId: true, deviceFingerprint: true, latitude: true, longitude: true, timestamp: true }, take: 100000 }),
    prisma.organization.findMany({ where: REAL_ORG, select: { id: true, name: true, attendanceRetentionMonths: true } }),
    prisma.consoleLogin.findMany({ orderBy: { createdAt: "desc" }, take: 30, select: { userId: true, createdAt: true, ip: true, userAgent: true } }),
    prisma.user.findMany({ where: { role: "ADMIN", org: REAL_ORG }, select: { orgId: true, termsVersion: true } }),
    prisma.organization.findMany({ where: { ...REAL_ORG, attendanceRetentionMonths: { not: null } }, select: { id: true, attendanceRetentionMonths: true } }),
  ]);

  const fraud = fraudByCompany(punches as PunchFact[]);
  const loginUsers = await prisma.user.findMany({ where: { id: { in: [...new Set(logins.map((l) => l.userId))] } }, select: { id: true, email: true } });
  const emailOf = new Map(loginUsers.map((u) => [u.id, u.email]));
  const nameOf = new Map(orgs.map((o) => [o.id, o.name]));

  // Conformité : entreprises dont au moins un administrateur n'a pas accepté la version en vigueur des CGU.
  const termsMissing = orgs.filter((o) => admins.some((a) => a.orgId === o.id && a.termsVersion !== CURRENT_TERMS_VERSION)).map((o) => o.name);

  // Conservation : pointages au-delà de la durée configurée, par entreprise.
  const retentionOverdue: { name: string; months: number; count: number }[] = [];
  for (const r of retention) {
    const limit = new Date(now.getTime() - (r.attendanceRetentionMonths ?? 0) * 30 * DAY);
    const count = await prisma.attendance.count({ where: { orgId: r.id, timestamp: { lt: limit } } });
    if (count > 0) retentionOverdue.push({ name: nameOf.get(r.id) ?? "—", months: r.attendanceRetentionMonths ?? 0, count });
  }

  return {
    fraud: fraud.map((f) => ({ ...f, name: nameOf.get(f.orgId) ?? "—" })),
    termsMissing,
    retentionOverdue,
    encryptionConfigured: Boolean(process.env.ENCRYPTION_KEY || process.env.AUTH_SECRET),
    logins: logins.map((l) => ({
      at: l.createdAt,
      ip: l.ip,
      browser: (l.userAgent ?? "").slice(0, 60),
      who: emailOf.get(l.userId) ? maskEmailAddress(decryptDataUrl(emailOf.get(l.userId) as string)) : "—",
    })),
  };
}
