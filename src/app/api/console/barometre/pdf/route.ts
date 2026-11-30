import { NextResponse } from "next/server";
import { jsPDF } from "jspdf";
import { requireConsoleUser } from "@/lib/console/guard";
import { logConsoleAudit } from "@/lib/console/consoleAudit";
import { loadBarometer } from "@/lib/console/barometerData";
import { MIN_COMPANIES } from "@/lib/console/barometer";

export const dynamic = "force-dynamic";

/** Baromètre de la ponctualité en PDF, aux couleurs sobres de Manguifi. Réservé au propriétaire. */
export async function GET() {
  let actor;
  try {
    actor = await requireConsoleUser("owner");
  } catch {
    return NextResponse.json({ error: "Accès refusé." }, { status: 403 });
  }
  const b = await loadBarometer(90);
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  let y = 24;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("Baromètre de la ponctualité", 20, y);
  y += 8;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Période : 90 derniers jours · édité le ${new Date().toLocaleDateString("fr-FR")}`, 20, y);
  y += 6;
  doc.text(`Groupes de moins de ${MIN_COMPANIES} entreprises non publiés. Données agrégées, sans nom de personne.`, 20, y);
  y += 12;

  const section = (title: string, rows: { key: string; rate: number | null; companies: number }[]) => {
    doc.setFont("helvetica", "bold");
    doc.text(title, 20, y);
    y += 6;
    doc.setFont("helvetica", "normal");
    for (const r of rows.slice(0, 14)) {
      doc.text(r.key, 24, y);
      doc.text(r.rate === null ? "données insuffisantes" : `${r.rate.toLocaleString("fr-FR")} %`, 120, y);
      doc.text(`${r.companies} entreprises`, 170, y, { align: "right" });
      y += 5.5;
    }
    y += 4;
  };
  section("Ensemble", b.total);
  section("Par secteur", b.bySector);
  section("Par jour de la semaine", b.byWeekday);
  section("Par tranche horaire d'arrivée", b.byHour);

  const buffer = doc.output("arraybuffer");
  await logConsoleAudit({ actorId: actor.id, orgId: actor.orgId, action: "console.export", entityType: "Export", entityId: "barometre", after: { days: 90 } });
  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="barometre-ponctualite-${stamp}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
