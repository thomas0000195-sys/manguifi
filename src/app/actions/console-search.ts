"use server";

import { prisma } from "@/lib/prisma";
import { requireConsoleUser } from "@/lib/console/guard";
import { toE164, hashPhone } from "@/lib/phone";

export type SearchResult = { kind: string; label: string; href: string };

/**
 * Recherche universelle de la console : entreprises (nom), employés (matricule ou téléphone exact),
 * factures (numéro), prospects (nom), tickets (sujet). Résultats limités, liens vers les fiches.
 */
export async function searchConsoleAction(query: string): Promise<SearchResult[]> {
  await requireConsoleUser("owner");
  const q = query.trim();
  if (q.length < 2) return [];
  const out: SearchResult[] = [];

  const companies = await prisma.organization.findMany({ where: { name: { contains: q, mode: "insensitive" }, isDemo: false }, take: 5, select: { id: true, name: true } });
  for (const c of companies) out.push({ kind: "Entreprise", label: c.name, href: `/console/entreprises/${c.id}` });

  if (/^MGF-/i.test(q)) {
    const emp = await prisma.employee.findMany({ where: { matricule: { equals: q.toUpperCase() } }, take: 5, select: { matricule: true, org: { select: { id: true, name: true } } } });
    for (const e of emp) out.push({ kind: "Matricule", label: `${e.matricule} · ${e.org.name}`, href: `/console/entreprises/${e.org.id}` });
  }

  const e164 = toE164(q);
  if (e164) {
    const emp = await prisma.employee.findMany({ where: { phoneHash: hashPhone(e164) }, take: 5, select: { matricule: true, org: { select: { id: true, name: true } } } });
    for (const e of emp) out.push({ kind: "Téléphone", label: `${e.matricule} · ${e.org.name}`, href: `/console/entreprises/${e.org.id}` });
  }

  const invoice = /^MGF-FAC-(\d{4})-(\d+)$/i.exec(q);
  if (invoice) {
    const p = await prisma.payment.findFirst({ where: { invoiceNumber: Number(invoice[2]) }, select: { id: true, subscription: { select: { org: { select: { name: true } } } } } });
    if (p) out.push({ kind: "Facture", label: `${q.toUpperCase()} · ${p.subscription.org.name}`, href: `/api/console/factures/${p.id}` });
  }

  const prospects = await prisma.prospect.findMany({ where: { companyName: { contains: q, mode: "insensitive" } }, take: 5, select: { id: true, companyName: true } });
  for (const p of prospects) out.push({ kind: "Prospect", label: p.companyName, href: "/console/prospects" });

  const tickets = await prisma.ticket.findMany({ where: { subject: { contains: q, mode: "insensitive" } }, take: 5, select: { id: true, subject: true } });
  for (const t of tickets) out.push({ kind: "Ticket", label: t.subject, href: `/console/tickets/${t.id}` });

  return out.slice(0, 20);
}
