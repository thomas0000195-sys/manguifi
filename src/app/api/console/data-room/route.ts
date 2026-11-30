import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { requireConsoleUser } from "@/lib/console/guard";
import { logConsoleAudit } from "@/lib/console/consoleAudit";

export const dynamic = "force-dynamic";

/** Data room : historique quotidien de tous les indicateurs, et encaissements par mois. Réservé au propriétaire. */
export async function GET() {
  let actor;
  try {
    actor = await requireConsoleUser("owner");
  } catch {
    return NextResponse.json({ error: "Accès refusé." }, { status: 403 });
  }
  const snapshots = await prisma.metricSnapshot.findMany({ orderBy: { day: "asc" } });
  const payments = await prisma.payment.findMany({ select: { amount: true, paidAt: true } });

  const wb = new ExcelJS.Workbook();
  const daily = wb.addWorksheet("Indicateurs quotidiens");
  daily.columns = [
    { header: "Jour", key: "day", width: 12 }, { header: "MRR", key: "mrr", width: 14 },
    { header: "Clients payants", key: "payingCompanies", width: 16 }, { header: "En essai", key: "trialCompanies", width: 12 },
    { header: "Employés actifs", key: "activeEmployees", width: 16 }, { header: "Pointages du jour", key: "punchesDay", width: 16 },
    { header: "Encaissé du jour", key: "collectedDay", width: 16 }, { header: "Nouvelles entreprises", key: "newCompanies", width: 20 },
    { header: "Résiliations", key: "churnedCompanies", width: 14 },
  ];
  daily.getRow(1).font = { bold: true };
  for (const s of snapshots) daily.addRow(s);
  daily.getColumn("day").numFmt = "dd/mm/yyyy";
  for (const k of ["mrr", "collectedDay"]) daily.getColumn(k).numFmt = '#,##0 "FCFA"';

  const monthly = wb.addWorksheet("Encaissements par mois");
  monthly.columns = [{ header: "Mois", key: "m", width: 12 }, { header: "Encaissé (FCFA)", key: "v", width: 18 }, { header: "Paiements", key: "n", width: 12 }];
  monthly.getRow(1).font = { bold: true };
  const byMonth = new Map<string, { v: number; n: number }>();
  for (const p of payments) {
    const k = `${p.paidAt.getUTCFullYear()}-${String(p.paidAt.getUTCMonth() + 1).padStart(2, "0")}`;
    const cur = byMonth.get(k) ?? { v: 0, n: 0 };
    byMonth.set(k, { v: cur.v + p.amount, n: cur.n + 1 });
  }
  for (const [m, v] of [...byMonth.entries()].sort()) monthly.addRow({ m, v: v.v, n: v.n });
  monthly.getColumn("v").numFmt = '#,##0 "FCFA"';

  const buffer = await wb.xlsx.writeBuffer();
  await logConsoleAudit({ actorId: actor.id, orgId: actor.orgId, action: "console.export", entityType: "Export", entityId: "data-room", after: { days: snapshots.length } });
  return new NextResponse(buffer as ArrayBuffer, { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": "attachment; filename=\"manguifi-data-room.xlsx\"", "Cache-Control": "no-store" } });
}
