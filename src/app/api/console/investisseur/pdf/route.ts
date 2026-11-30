import { NextResponse } from "next/server";
import { jsPDF } from "jspdf";
import { prisma } from "@/lib/prisma";
import { requireConsoleUser } from "@/lib/console/guard";
import { logConsoleAudit } from "@/lib/console/consoleAudit";
import { loadBusinessIndicators } from "@/lib/console/indicatorsData";
import { changePct } from "@/lib/console/cockpit";

export const dynamic = "force-dynamic";

/**
 * Fiche mensuelle en une page, pour investisseurs. Chiffres agrégés uniquement,
 * aucun nom de personne. Les faits marquants sont saisis dans les réglages.
 */
export async function GET() {
  let actor;
  try {
    actor = await requireConsoleUser("owner");
  } catch {
    return NextResponse.json({ error: "Accès refusé." }, { status: 403 });
  }
  const now = new Date();
  const biz = await loadBusinessIndicators(now);
  const snapshot = await prisma.metricSnapshot.findFirst({ where: { day: { lte: new Date(now.getTime() - 30 * 86400000) } }, orderBy: { day: "desc" } });
  const highlight = await prisma.platformSetting.findUnique({ where: { key: "investorHighlights" } });
  const text = typeof highlight?.value === "string" ? highlight.value : "";
  const fcfa = (n: number) => `${n.toLocaleString("fr-FR").replace(/ | /g, " ")} FCFA`;

  const doc = new jsPDF({ unit: "mm", format: "a4" });
  let y = 24;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("Manguifi : fiche mensuelle", 20, y);
  y += 7;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Édité le ${now.toLocaleDateString("fr-FR", { timeZone: "UTC" })}`, 20, y);
  y += 12;
  const line = (label: string, value: string) => { doc.text(label, 20, y); doc.text(value, 190, y, { align: "right" }); y += 7; };
  line("MRR", fcfa(biz.mrr));
  line("Croissance du MRR sur 30 jours", snapshot ? `${changePct(biz.mrr, snapshot.mrr) ?? "—"} %` : "pas encore d'historique");
  line("ARR", fcfa(biz.arr));
  line("Clients payants", String(biz.activePaying));
  line("Clients en essai", String(biz.trials));
  line("Désabonnement mensuel", `${Math.round(biz.churnRate * 1000) / 10} %`);
  line("Encaissé sur 12 mois", fcfa(biz.collectedLast12Months));
  y += 6;
  doc.setFont("helvetica", "bold");
  doc.text("Faits marquants", 20, y);
  y += 7;
  doc.setFont("helvetica", "normal");
  for (const l of doc.splitTextToSize(text || "À renseigner dans les réglages.", 170)) { doc.text(l, 20, y); y += 5.5; }

  const buffer = doc.output("arraybuffer");
  await logConsoleAudit({ actorId: actor.id, orgId: actor.orgId, action: "console.export", entityType: "Export", entityId: "investisseur" });
  const stamp = now.toISOString().slice(0, 7);
  return new NextResponse(buffer, { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="manguifi-fiche-${stamp}.pdf"`, "Cache-Control": "no-store" } });
}
