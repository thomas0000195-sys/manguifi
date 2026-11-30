import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireConsoleUser } from "@/lib/console/guard";
import { logConsoleAudit } from "@/lib/console/consoleAudit";
import { buildInvoicePdf } from "@/lib/console/invoicePdf";
import { formatInvoiceNumber } from "@/lib/console/billing";

export const dynamic = "force-dynamic";

/** Téléchargement d'une facture PDF. Réservé au super admin, vérifié à chaque appel. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  let actor;
  try {
    actor = await requireConsoleUser("billing");
  } catch {
    return NextResponse.json({ error: "Accès refusé." }, { status: 403 });
  }

  const { id } = await params;
  const payment = await prisma.payment.findUnique({
    where: { id },
    include: { subscription: { include: { org: true } } },
  });
  if (!payment || payment.invoiceNumber === null) {
    return NextResponse.json({ error: "Facture introuvable." }, { status: 404 });
  }

  const org = payment.subscription.org;
  const pdf = buildInvoicePdf({
    invoiceNumber: formatInvoiceNumber(payment.paidAt.getFullYear(), payment.invoiceNumber),
    issuedAt: payment.paidAt,
    client: { name: org.legalName || org.name, ninea: org.ninea, rccm: org.rccm, address: org.address },
    plan: payment.subscription.plan,
    billingCycle: payment.subscription.billingCycle,
    amount: payment.amount,
    method: payment.method,
    reference: payment.reference,
    periodStart: payment.periodCoveredStart,
    periodEnd: payment.periodCoveredEnd,
  });

  await logConsoleAudit({
    actorId: actor.id,
    orgId: org.id,
    action: "console.invoice_downloaded",
    entityType: "Payment",
    entityId: payment.id,
    after: { invoiceNumber: payment.invoiceNumber },
  });

  return new NextResponse(pdf, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${formatInvoiceNumber(payment.paidAt.getFullYear(), payment.invoiceNumber)}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
