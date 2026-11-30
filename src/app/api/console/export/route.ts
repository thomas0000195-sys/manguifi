import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { requireConsoleUser } from "@/lib/console/guard";
import { logConsoleAudit } from "@/lib/console/consoleAudit";
import { formatInvoiceNumber } from "@/lib/console/billing";

export const dynamic = "force-dynamic";

const DATE_FMT = "dd/mm/yyyy";
const FCFA_FMT = '#,##0 "FCFA"';

function parseDate(value: string | null): Date | undefined {
  if (!value) return undefined;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

function sheet(wb: ExcelJS.Workbook, name: string, columns: Partial<ExcelJS.Column>[]) {
  const ws = wb.addWorksheet(name);
  ws.columns = columns as ExcelJS.Column[];
  ws.getRow(1).font = { bold: true };
  return ws;
}

/**
 * Export Excel (.xlsx) : entreprises, abonnements ou paiements, filtrable par période.
 * Réservé au super admin, vérifié à chaque appel. Lecture seule.
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const type = sp.get("type") ?? "";
  // Entreprises : lecture ouverte. Abonnements et paiements : facturation seulement.
  const area = type === "entreprises" ? "any" : "billing";
  let actor;
  try {
    actor = await requireConsoleUser(area);
  } catch {
    return NextResponse.json({ error: "Accès refusé." }, { status: 403 });
  }

  const from = parseDate(sp.get("from"));
  const to = parseDate(sp.get("to"));
  const range = (field: "createdAt" | "paidAt") =>
    from || to ? { [field]: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {};

  const wb = new ExcelJS.Workbook();
  wb.creator = "Manguifi";
  wb.created = new Date();

  if (type === "entreprises") {
    const orgs = await prisma.organization.findMany({
      where: { isDemo: false, users: { none: { role: "SUPER_ADMIN" } }, ...range("createdAt") },
      orderBy: { createdAt: "desc" },
      include: { subscription: true, _count: { select: { employees: true, sites: true } } },
    });
    const ws = sheet(wb, "Entreprises", [
      { header: "Nom", key: "name", width: 32 },
      { header: "Raison sociale", key: "legalName", width: 32 },
      { header: "NINEA", key: "ninea", width: 16 },
      { header: "RCCM", key: "rccm", width: 16 },
      { header: "Secteur", key: "sector", width: 18 },
      { header: "Formule", key: "plan", width: 14 },
      { header: "Statut abonnement", key: "status", width: 18 },
      { header: "Employés", key: "employees", width: 12 },
      { header: "Sites", key: "sites", width: 10 },
      { header: "Inscrite le", key: "createdAt", width: 14 },
      { header: "Archivée", key: "archived", width: 12 },
    ]);
    for (const o of orgs) {
      ws.addRow({
        name: o.name,
        legalName: o.legalName,
        ninea: o.ninea,
        rccm: o.rccm,
        sector: o.sector,
        plan: o.subscription?.plan ?? "—",
        status: o.subscription?.status ?? "Non configuré",
        employees: o._count.employees,
        sites: o._count.sites,
        createdAt: o.createdAt,
        archived: o.deletedAt ? "Oui" : "Non",
      });
    }
    ws.getColumn("createdAt").numFmt = DATE_FMT;
  } else if (type === "abonnements") {
    const subs = await prisma.subscription.findMany({
      where: { org: { users: { none: { role: "SUPER_ADMIN" } } }, ...(from || to ? { updatedAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}) },
      orderBy: { updatedAt: "desc" },
      include: { org: { select: { name: true } } },
    });
    const ws = sheet(wb, "Abonnements", [
      { header: "Entreprise", key: "org", width: 32 },
      { header: "Formule", key: "plan", width: 14 },
      { header: "Cycle", key: "cycle", width: 12 },
      { header: "Prix appliqué", key: "price", width: 16 },
      { header: "Offre fondateurs", key: "founder", width: 16 },
      { header: "Fin de l'offre", key: "founderEnd", width: 14 },
      { header: "Statut", key: "status", width: 14 },
      { header: "Fin d'essai", key: "trialEnd", width: 14 },
      { header: "Période en cours : fin", key: "periodEnd", width: 20 },
    ]);
    for (const s of subs) {
      ws.addRow({
        org: s.org.name,
        plan: s.plan,
        cycle: s.billingCycle === "ANNUEL" ? "Annuel" : "Mensuel",
        price: s.priceApplied,
        founder: s.isFounderOffer ? "Oui" : "Non",
        founderEnd: s.founderOfferEndDate,
        status: s.status,
        trialEnd: s.trialEndDate,
        periodEnd: s.currentPeriodEnd,
      });
    }
    ws.getColumn("price").numFmt = FCFA_FMT;
    ws.getColumn("founderEnd").numFmt = DATE_FMT;
    ws.getColumn("trialEnd").numFmt = DATE_FMT;
    ws.getColumn("periodEnd").numFmt = DATE_FMT;
  } else if (type === "paiements") {
    const payments = await prisma.payment.findMany({
      where: { ...range("paidAt"), subscription: { org: { users: { none: { role: "SUPER_ADMIN" } } } } },
      orderBy: { paidAt: "desc" },
      include: { subscription: { include: { org: { select: { name: true } } } } },
    });
    const ws = sheet(wb, "Paiements", [
      { header: "Facture", key: "invoice", width: 18 },
      { header: "Entreprise", key: "org", width: 32 },
      { header: "Montant", key: "amount", width: 16 },
      { header: "Mode", key: "method", width: 14 },
      { header: "Référence", key: "reference", width: 20 },
      { header: "Payé le", key: "paidAt", width: 14 },
      { header: "Période : début", key: "start", width: 16 },
      { header: "Période : fin", key: "end", width: 16 },
    ]);
    for (const p of payments) {
      ws.addRow({
        invoice: p.invoiceNumber ? formatInvoiceNumber(p.paidAt.getFullYear(), p.invoiceNumber) : "—",
        org: p.subscription.org.name,
        amount: p.amount,
        method: p.method,
        reference: p.reference,
        paidAt: p.paidAt,
        start: p.periodCoveredStart,
        end: p.periodCoveredEnd,
      });
    }
    ws.getColumn("amount").numFmt = FCFA_FMT;
    ws.getColumn("paidAt").numFmt = DATE_FMT;
    ws.getColumn("start").numFmt = DATE_FMT;
    ws.getColumn("end").numFmt = DATE_FMT;
  } else {
    return NextResponse.json({ error: "Type d'export inconnu : entreprises, abonnements ou paiements." }, { status: 400 });
  }

  const buffer = await wb.xlsx.writeBuffer();
  const stamp = new Date().toISOString().slice(0, 10);

  await logConsoleAudit({
    actorId: actor.id,
    orgId: actor.orgId,
    action: "console.export",
    entityType: "Export",
    entityId: type,
    after: { type, from: from ?? null, to: to ?? null },
  });

  return new NextResponse(buffer as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="manguifi-${type}-${stamp}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
