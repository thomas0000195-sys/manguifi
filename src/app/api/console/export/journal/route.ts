import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { requireConsoleUser } from "@/lib/console/guard";
import { logConsoleAudit } from "@/lib/console/consoleAudit";
import { formatInvoiceNumber } from "@/lib/console/billing";
import { getConsoleSettings } from "@/lib/console/settings";

export const dynamic = "force-dynamic";

/**
 * Journal des ventes (Excel) : une ligne par encaissement, HT et TVA calculés
 * selon le réglage TVA, totaux mensuels et annuels. Réservé au propriétaire.
 */
export async function GET(req: NextRequest) {
  let actor;
  try {
    actor = await requireConsoleUser("owner");
  } catch {
    return NextResponse.json({ error: "Accès refusé." }, { status: 403 });
  }
  const sp = req.nextUrl.searchParams;
  const from = sp.get("from") ? new Date(sp.get("from") as string) : undefined;
  const to = sp.get("to") ? new Date(sp.get("to") as string) : undefined;
  const settings = await getConsoleSettings();
  const rate = settings.tax.enabled ? settings.tax.ratePercent / 100 : 0;

  const payments = await prisma.payment.findMany({
    where: { ...(from || to ? { paidAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}) },
    orderBy: { paidAt: "asc" },
    include: { subscription: { include: { org: { select: { name: true, legalName: true, ninea: true } } } } },
  });

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Journal des ventes");
  ws.columns = [
    { header: "Numéro", key: "num", width: 18 }, { header: "Date", key: "date", width: 12 },
    { header: "Client", key: "client", width: 30 }, { header: "NINEA", key: "ninea", width: 16 },
    { header: "Formule", key: "plan", width: 12 }, { header: "Période : début", key: "ps", width: 14 },
    { header: "Période : fin", key: "pe", width: 14 }, { header: "Montant HT", key: "ht", width: 14 },
    { header: "TVA", key: "tva", width: 12 }, { header: "Montant TTC", key: "ttc", width: 14 },
    { header: "Mode", key: "mode", width: 14 }, { header: "Date d'encaissement", key: "enc", width: 18 },
    { header: "Statut", key: "statut", width: 12 },
  ];
  ws.getRow(1).font = { bold: true };

  const monthly = new Map<string, { ht: number; tva: number; ttc: number }>();
  for (const p of payments) {
    const ttc = p.amount;
    const ht = rate > 0 ? Math.round(ttc / (1 + rate)) : ttc;
    const tva = ttc - ht;
    const key = `${p.paidAt.getUTCFullYear()}-${String(p.paidAt.getUTCMonth() + 1).padStart(2, "0")}`;
    const m = monthly.get(key) ?? { ht: 0, tva: 0, ttc: 0 };
    monthly.set(key, { ht: m.ht + ht, tva: m.tva + tva, ttc: m.ttc + ttc });
    ws.addRow({
      num: p.invoiceNumber ? formatInvoiceNumber(p.paidAt.getFullYear(), p.invoiceNumber) : "—",
      date: p.paidAt, client: p.subscription.org.legalName || p.subscription.org.name,
      ninea: p.subscription.org.ninea ?? "", plan: p.subscription.plan,
      ps: p.periodCoveredStart, pe: p.periodCoveredEnd, ht, tva, ttc,
      mode: p.method, enc: p.paidAt, statut: "Encaissé",
    });
  }
  for (const k of ["date", "ps", "pe", "enc"]) ws.getColumn(k).numFmt = "dd/mm/yyyy";
  for (const k of ["ht", "tva", "ttc"]) ws.getColumn(k).numFmt = '#,##0 "FCFA"';

  const totals = wb.addWorksheet("Totaux mensuels");
  totals.columns = [{ header: "Mois", key: "m", width: 12 }, { header: "HT", key: "ht", width: 16 }, { header: "TVA", key: "tva", width: 14 }, { header: "TTC", key: "ttc", width: 16 }];
  totals.getRow(1).font = { bold: true };
  let year = { ht: 0, tva: 0, ttc: 0 };
  for (const [m, v] of [...monthly.entries()].sort()) {
    totals.addRow({ m, ...v });
    year = { ht: year.ht + v.ht, tva: year.tva + v.tva, ttc: year.ttc + v.ttc };
  }
  totals.addRow({ m: "Total", ...year }).font = { bold: true };
  for (const k of ["ht", "tva", "ttc"]) totals.getColumn(k).numFmt = '#,##0 "FCFA"';

  const buffer = await wb.xlsx.writeBuffer();
  await logConsoleAudit({ actorId: actor.id, orgId: actor.orgId, action: "console.export", entityType: "Export", entityId: "journal", after: { rows: payments.length, tax: settings.tax.enabled } });
  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(buffer as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="journal-ventes-${stamp}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
