import { prisma } from "@/lib/prisma";
import { decryptDataUrlForDisplay } from "@/lib/crypto";
import { maskEmailAddress } from "@/lib/console/mask";
import { computeAccess } from "@/lib/subscription";

const DAY = 24 * 60 * 60 * 1000;

/**
 * Données de la fiche entreprise. Agrégats et métadonnées uniquement : jamais de
 * pointage détaillé, ni de données sensibles des employés (téléphone, photo).
 */
export async function getCompanyDetail(id: string) {
  const org = await prisma.organization.findUnique({
    where: { id },
    include: {
      users: { where: { role: "ADMIN" }, take: 1, select: { email: true, termsVersion: true, termsAcceptedAt: true } },
      subscription: true,
      companyNotes: { orderBy: { createdAt: "desc" }, take: 50, select: { id: true, body: true, createdAt: true, authorId: true } },
      sites: { orderBy: { name: "asc" }, select: { id: true, name: true, address: true, radiusMeters: true, active: true } },
      _count: { select: { sites: true, employees: true, teams: true } },
    },
  });
  if (!org || org.isDemo) return null;

  const now = new Date();
  const since7 = new Date(now.getTime() - 7 * DAY);
  const since30 = new Date(now.getTime() - 30 * DAY);

  const [punches7, punches30, lastPunch, admins, responsables, activeEmployees, payments] = await Promise.all([
    prisma.attendance.count({ where: { orgId: id, timestamp: { gte: since7 } } }),
    prisma.attendance.count({ where: { orgId: id, timestamp: { gte: since30 } } }),
    prisma.attendance.findFirst({ where: { orgId: id }, orderBy: { timestamp: "desc" }, select: { timestamp: true } }),
    prisma.user.count({ where: { orgId: id, role: "ADMIN" } }),
    prisma.user.count({ where: { orgId: id, role: "RESPONSABLE" } }),
    prisma.employee.count({ where: { orgId: id, status: "ACTIF" } }),
    org.subscription
      ? prisma.payment.findMany({ where: { subscriptionId: org.subscription.id }, orderBy: { paidAt: "desc" }, take: 50 })
      : Promise.resolve([]),
  ]);

  const admin = org.users[0];
  const [derogations, features] = await Promise.all([
    prisma.limitException.findMany({
      where: { orgId: id },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { id: true, extraEmployees: true, extraSites: true, expiresAt: true, reason: true, createdAt: true },
    }),
    prisma.companyFeature.findMany({ where: { orgId: id }, select: { feature: true, enabled: true } }),
  ]);
  const activeExtras = derogations
    .filter((d) => d.expiresAt > now)
    .reduce((acc, d) => ({ employees: acc.employees + d.extraEmployees, sites: acc.sites + d.extraSites }), { employees: 0, sites: 0 });
  const access = computeAccess(org.subscription, now, activeExtras);

  return {
    id: org.id,
    name: org.name,
    archived: !!org.deletedAt,
    deletedAt: org.deletedAt,
    suspended: !!org.suspendedAt,
    createdAt: org.createdAt,
    legal: {
      legalName: org.legalName,
      ninea: org.ninea,
      rccm: org.rccm,
      address: org.address,
      contactPhone: org.contactPhone,
      contactEmail: org.contactEmail,
      sector: org.sector,
    },
    adminEmail: admin?.email ? maskEmailAddress(decryptDataUrlForDisplay(admin.email)) : "—",
    adminTerms: { version: admin?.termsVersion ?? null, acceptedAt: admin?.termsAcceptedAt ?? null },
    team: { admins, responsables, activeEmployees, teams: org._count.teams },
    sites: org.sites,
    siteCount: org._count.sites,
    subscription: org.subscription,
    access,
    payments,
    activity: { punches7, punches30, lastPunch: lastPunch?.timestamp ?? null },
    notes: org.companyNotes,
    derogations,
    features: FEATURE_LIST.map((key) => ({ key, enabled: features.find((f) => f.feature === key)?.enabled === true })),
  };
}

const FEATURE_LIST = ["PAYROLL_EXPORT", "MULTI_SITE", "ADVANCED_REPORTS"] as const;

/** Liste des entreprises pour l'écran principal, avec formule et état d'essai. */
export async function listCompanies(params: { q: string; status: string; archived: boolean }) {
  const orgs = await prisma.organization.findMany({
    where: {
      isDemo: false,
      users: { none: { role: "SUPER_ADMIN" } },
      deletedAt: params.archived ? { not: null } : null,
      ...(params.q ? { name: { contains: params.q, mode: "insensitive" } } : {}),
      ...(params.status === "suspended" ? { suspendedAt: { not: null } } : params.status === "active" ? { suspendedAt: null } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 300,
    select: {
      id: true,
      name: true,
      createdAt: true,
      suspendedAt: true,
      deletedAt: true,
      subscription: { select: { plan: true, status: true, trialEndDate: true, currentPeriodEnd: true, customMaxEmployees: true, customMaxSites: true } },
      _count: { select: { sites: true, employees: true } },
    },
  });
  return orgs;
}

/** Chronologie d'une entreprise : inscription, paiements, changements de formule, tickets, notes, incidents. Sans donnée personnelle d'employé. */
export async function loadCompanyTimeline(orgId: string) {
  const TIMELINE_ACTIONS: Record<string, string> = {
    "console.subscription_created": "Abonnement créé",
    "console.subscription_changed": "Changement de formule",
    "console.promo_applied": "Code promo appliqué",
    "console.trial_extended": "Essai prolongé",
    "console.derogation_granted": "Dérogation accordée",
    "console.company_suspended": "Entreprise suspendue",
    "console.company_reactivated": "Entreprise réactivée",
    "console.company_archived": "Entreprise archivée",
  };
  const [org, payments, tickets, notes, incidents, audits] = await Promise.all([
    prisma.organization.findUnique({ where: { id: orgId }, select: { createdAt: true } }),
    prisma.payment.findMany({ where: { subscription: { orgId } }, orderBy: { paidAt: "desc" }, take: 20, select: { amount: true, paidAt: true } }),
    prisma.ticket.findMany({ where: { orgId }, orderBy: { createdAt: "desc" }, take: 20, select: { subject: true, createdAt: true } }),
    prisma.companyNote.findMany({ where: { orgId }, orderBy: { createdAt: "desc" }, take: 20, select: { createdAt: true } }),
    prisma.errorLog.findMany({ where: { companyId: orgId }, orderBy: { createdAt: "desc" }, take: 20, select: { message: true, createdAt: true } }),
    prisma.auditLog.findMany({ where: { orgId, action: { in: Object.keys(TIMELINE_ACTIONS) } }, orderBy: { createdAt: "desc" }, take: 20, select: { action: true, createdAt: true } }),
  ]);
  const events = [
    ...(org ? [{ at: org.createdAt, label: "Inscription de l'entreprise" }] : []),
    ...payments.map((p) => ({ at: p.paidAt, label: `Paiement de ${p.amount.toLocaleString("fr-FR")} FCFA` })),
    ...audits.map((a) => ({ at: a.createdAt, label: TIMELINE_ACTIONS[a.action] ?? a.action })),
    ...tickets.map((t) => ({ at: t.createdAt, label: `Ticket : ${t.subject}` })),
    ...notes.map((n) => ({ at: n.createdAt, label: "Note interne ajoutée" })),
    ...incidents.map((i) => ({ at: i.createdAt, label: `Incident : ${i.message.slice(0, 80)}` })),
  ];
  return events.sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, 40);
}
