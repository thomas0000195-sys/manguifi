import { jsPDF } from "jspdf";

/**
 * Identité de Manguifi sur les factures. Lue depuis l'environnement : le NINEA
 * et le RCCM ne sont pas encore fournis, la facture l'indique clairement
 * plutôt que d'inventer une valeur.
 */
export function manguifiIdentity() {
  return {
    legalName: process.env.MANGUIFI_LEGAL_NAME || "Manguifi",
    ninea: process.env.MANGUIFI_NINEA || "À renseigner",
    rccm: process.env.MANGUIFI_RCCM || "À renseigner",
    address: process.env.MANGUIFI_ADDRESS || "Dakar, Sénégal",
  };
}

export type InvoiceData = {
  invoiceNumber: string;
  issuedAt: Date;
  client: { name: string; ninea: string | null; rccm: string | null; address: string | null };
  plan: string;
  billingCycle: string;
  amount: number;
  method: string;
  reference: string | null;
  periodStart: Date;
  periodEnd: Date;
};

function fcfa(amount: number): string {
  return `${amount.toLocaleString("fr-FR")} FCFA`;
}

function date(d: Date): string {
  return d.toLocaleDateString("fr-FR");
}

/** Facture PDF A4 : identité Manguifi, client, formule, période et montant. */
export function buildInvoicePdf(data: InvoiceData): ArrayBuffer {
  const me = manguifiIdentity();
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const left = 20;
  let y = 24;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("FACTURE", left, y);
  doc.setFontSize(11);
  doc.text(data.invoiceNumber, 190, y, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  y += 6;
  doc.text(`Date d'émission : ${date(data.issuedAt)}`, 190, y, { align: "right" });

  y += 14;
  doc.setFont("helvetica", "bold");
  doc.text("Émetteur", left, y);
  doc.text("Client", 110, y);
  doc.setFont("helvetica", "normal");
  y += 6;
  const issuer = [me.legalName, me.address, `NINEA : ${me.ninea}`, `RCCM : ${me.rccm}`];
  const client = [data.client.name, data.client.address ?? "", `NINEA : ${data.client.ninea ?? "—"}`, `RCCM : ${data.client.rccm ?? "—"}`];
  issuer.forEach((line, i) => doc.text(line, left, y + i * 5));
  client.forEach((line, i) => doc.text(line, 110, y + i * 5));

  y += 32;
  doc.setFont("helvetica", "bold");
  doc.text("Désignation", left, y);
  doc.text("Montant", 190, y, { align: "right" });
  doc.line(left, y + 2, 190, y + 2);
  doc.setFont("helvetica", "normal");
  y += 9;
  doc.text(`Abonnement Manguifi, formule ${data.plan} (${data.billingCycle === "ANNUEL" ? "annuel" : "mensuel"})`, left, y);
  doc.text(fcfa(data.amount), 190, y, { align: "right" });
  y += 6;
  doc.setFontSize(9);
  doc.text(`Période couverte : du ${date(data.periodStart)} au ${date(data.periodEnd)}`, left, y);
  y += 10;

  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.text(`Total : ${fcfa(data.amount)}`, 190, y, { align: "right" });
  doc.setFont("helvetica", "normal");
  y += 10;
  doc.text(`Mode de règlement : ${data.method}${data.reference ? ` · Référence : ${data.reference}` : ""}`, left, y);

  doc.setFontSize(8);
  doc.text("Merci de votre confiance. Manguifi, pointage par QR code et GPS.", left, 285);

  return doc.output("arraybuffer");
}
