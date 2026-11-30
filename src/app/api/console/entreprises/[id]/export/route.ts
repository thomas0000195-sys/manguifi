import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireConsoleUser } from "@/lib/console/guard";
import { logConsoleAudit } from "@/lib/console/consoleAudit";
import { decryptDataUrl } from "@/lib/crypto";

export const dynamic = "force-dynamic";

/**
 * Export complet d'une entreprise au format JSON (droit d'accès et portabilité).
 * Réservé au propriétaire de la console. Tracé dans le journal. Contient des
 * données personnelles : à remettre uniquement à l'entreprise qui la demande.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  let actor;
  try {
    actor = await requireConsoleUser("owner");
  } catch {
    return NextResponse.json({ error: "Accès refusé." }, { status: 403 });
  }

  const { id } = await params;
  const org = await prisma.organization.findUnique({
    where: { id },
    include: {
      sites: true,
      teams: true,
      employees: { include: { team: { select: { name: true } } } },
      users: { select: { id: true, role: true, email: true, createdAt: true, termsVersion: true, termsAcceptedAt: true } },
      subscription: { include: { payments: true } },
      limitExceptions: true,
      companyFeatures: true,
      companyNotes: true,
    },
  });
  if (!org) return NextResponse.json({ error: "Entreprise introuvable." }, { status: 404 });

  const attendances = await prisma.attendance.findMany({
    where: { orgId: id },
    orderBy: { timestamp: "asc" },
    select: { timestamp: true, type: true, siteId: true, employeeId: true, confidence: true, isAnomaly: true, anomalyType: true },
  });

  const payload = {
    exportedAt: new Date().toISOString(),
    organization: {
      id: org.id,
      name: org.name,
      legalName: org.legalName,
      ninea: org.ninea,
      rccm: org.rccm,
      address: org.address,
      contactPhone: org.contactPhone,
      contactEmail: org.contactEmail,
      sector: org.sector,
      createdAt: org.createdAt,
      suspendedAt: org.suspendedAt,
      archivedAt: org.deletedAt,
    },
    sites: org.sites.map((s) => ({ id: s.id, name: s.name, address: s.address, latitude: s.latitude, longitude: s.longitude, radiusMeters: s.radiusMeters, active: s.active })),
    teams: org.teams.map((t) => ({ id: t.id, name: t.name })),
    employees: org.employees.map((e) => ({
      id: e.id,
      matricule: e.matricule,
      firstName: e.firstName,
      lastName: e.lastName,
      status: e.status,
      team: e.team?.name ?? null,
      phone: e.phone ? safeDecrypt(e.phone) : null,
      email: e.email ? safeDecrypt(e.email) : null,
      createdAt: e.createdAt,
    })),
    administrators: org.users.map((u) => ({
      id: u.id,
      role: u.role,
      email: u.email ? safeDecrypt(u.email) : null,
      createdAt: u.createdAt,
      termsVersion: u.termsVersion,
      termsAcceptedAt: u.termsAcceptedAt,
    })),
    subscription: org.subscription
      ? {
          plan: org.subscription.plan,
          billingCycle: org.subscription.billingCycle,
          priceApplied: org.subscription.priceApplied,
          status: org.subscription.status,
          trialEndDate: org.subscription.trialEndDate,
          currentPeriodStart: org.subscription.currentPeriodStart,
          currentPeriodEnd: org.subscription.currentPeriodEnd,
          payments: org.subscription.payments.map((p) => ({
            invoiceNumber: p.invoiceNumber,
            amount: p.amount,
            method: p.method,
            reference: p.reference,
            paidAt: p.paidAt,
            periodCoveredStart: p.periodCoveredStart,
            periodCoveredEnd: p.periodCoveredEnd,
          })),
        }
      : null,
    limitExceptions: org.limitExceptions.map((d) => ({ extraEmployees: d.extraEmployees, extraSites: d.extraSites, expiresAt: d.expiresAt, reason: d.reason, createdAt: d.createdAt })),
    features: org.companyFeatures.map((f) => ({ feature: f.feature, enabled: f.enabled })),
    attendances,
  };

  await logConsoleAudit({
    actorId: actor.id,
    orgId: org.id,
    action: "console.company_exported",
    entityType: "Organization",
    entityId: org.id,
    after: { employees: org.employees.length, attendances: attendances.length },
  });

  return new NextResponse(JSON.stringify(payload, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="export-${org.id}.json"`,
      "Cache-Control": "no-store",
    },
  });
}

/** Un champ chiffré illisible ne doit pas faire échouer l'export complet. */
function safeDecrypt(value: string): string | null {
  try {
    return decryptDataUrl(value);
  } catch {
    return null;
  }
}
