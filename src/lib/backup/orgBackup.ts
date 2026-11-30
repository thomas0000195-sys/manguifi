import { prisma } from "@/lib/prisma";

/**
 * Construit la sauvegarde d'une entreprise (version 2). Utilisée par la route
 * de sauvegarde quotidienne et par les tests de restauration : les deux restent identiques.
 * Les photos et documents restent chiffrés tels qu'en base.
 */
export async function buildOrgBackup(org: { id: string; name: string } & Record<string, unknown>) {
  const [sites, teams, employees, users, responsableTeams, attendances, justificatifs, overtimes, schedules] =
    await Promise.all([
      prisma.site.findMany({ where: { orgId: org.id } }),
      prisma.team.findMany({ where: { orgId: org.id } }),
      prisma.employee.findMany({ where: { orgId: org.id } }),
      // passwordHash is already a one-way bcrypt hash — safe to include so
      // a restore doesn't leave every account locked out.
      prisma.user.findMany({ where: { orgId: org.id } }),
      prisma.responsableTeam.findMany({ where: { user: { orgId: org.id } } }),
      prisma.attendance.findMany({ where: { orgId: org.id } }),
      prisma.justificatif.findMany({ where: { orgId: org.id } }),
      prisma.overtimeRecord.findMany({ where: { orgId: org.id } }),
      prisma.schedule.findMany({ where: { orgId: org.id } }),
    ]);

  // Photos and documents are written to the backup file exactly as they
  // are stored in the database — still AES-256-GCM encrypted (see
  // lib/crypto.ts). A previous version of this route decrypted them
  // "for readability", which meant every backup file on disk was a
  // plaintext copy of every employee photo and justificatif document.
  // restore-backup.ts writes them back verbatim, so no re-encryption is
  // needed there either.
  // Tables de la console (lot 1 à 3) : abonnements, paiements, dérogations,
  // modules, notes, tickets, journal. Sans elles, une restauration perdrait la facturation.
  const [subscription, limitExceptions, companyFeatures, companyNotes, tickets, auditLogs] = await Promise.all([
    prisma.subscription.findUnique({ where: { orgId: org.id }, include: { payments: true } }),
    prisma.limitException.findMany({ where: { orgId: org.id } }),
    prisma.companyFeature.findMany({ where: { orgId: org.id } }),
    prisma.companyNote.findMany({ where: { orgId: org.id } }),
    prisma.ticket.findMany({ where: { orgId: org.id }, include: { replies: true } }),
    prisma.auditLog.findMany({ where: { orgId: org.id } }),
  ]);

  const payload = {
    backupVersion: 2,
    backedUpAt: new Date().toISOString(),
    org,
    sites,
    teams,
    employees,
    users,
    responsableTeams,
    schedules,
    attendances,
    justificatifs,
    overtimes,
    subscription,
    limitExceptions,
    companyFeatures,
    companyNotes,
    tickets,
    auditLogs,
  };

  return payload;
}
