"use server";

import { prisma } from "@/lib/prisma";
import { requireConsoleUser } from "@/lib/console/guard";
import { logConsoleAudit } from "@/lib/console/consoleAudit";
import { encryptDataUrl, decryptDataUrl } from "@/lib/crypto";
import { isPlausibleEmail } from "@/lib/email";
import { createCompanyAction } from "./console-company";
import { revalidatePath } from "next/cache";

export type ProspectState = { error?: string; success?: boolean; message?: string };

export const PROSPECT_STAGES = ["A_CONTACTER", "CONTACTE", "DEMO_PLANIFIEE", "DEMO_FAITE", "ESSAI", "GAGNE", "PERDU"] as const;
export const PROSPECT_SOURCES = ["BOUCHE_A_OREILLE", "LINKEDIN", "TERRAIN", "PARRAINAGE", "PARTENAIRE", "SITE_WEB"] as const;
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Ajoute un prospect. Les coordonnées de contact sont chiffrées. */
export async function createProspectAction(_prev: ProspectState, formData: FormData): Promise<ProspectState> {
  const actor = await requireConsoleUser("owner");
  const companyName = text(formData, "companyName");
  const source = text(formData, "source");
  const email = text(formData, "contactEmail");
  if (companyName.length < 2) return { error: "Nom de l'entreprise requis." };
  if (!(PROSPECT_SOURCES as readonly string[]).includes(source)) return { error: "Source invalide." };
  if (email && !isPlausibleEmail(email)) return { error: "E-mail invalide." };
  const size = Number(text(formData, "sizeEstimate") || 0);
  const value = Number(text(formData, "monthlyValue") || 0);
  const prospect = await prisma.prospect.create({
    data: {
      companyName,
      sector: text(formData, "sector") || null,
      city: text(formData, "city") || null,
      sizeEstimate: size > 0 ? size : null,
      contactName: text(formData, "contactName") ? encryptDataUrl(text(formData, "contactName")) : null,
      contactPhone: text(formData, "contactPhone") ? encryptDataUrl(text(formData, "contactPhone")) : null,
      contactEmail: email ? encryptDataUrl(email) : null,
      source: source as (typeof PROSPECT_SOURCES)[number],
      planWanted: text(formData, "planWanted") || null,
      monthlyValue: value > 0 ? value : null,
      nextAction: text(formData, "nextAction") || null,
      nextActionAt: text(formData, "nextActionAt") ? new Date(text(formData, "nextActionAt")) : null,
    },
  });
  await logConsoleAudit({ actorId: actor.id, orgId: actor.orgId, action: "console.prospect_created", entityType: "Prospect", entityId: prospect.id });
  revalidatePath("/console/prospects");
  return { success: true };
}

/** Change l'étape d'un prospect, avec la prochaine action. Une perte exige un motif. */
export async function updateProspectAction(_prev: ProspectState, formData: FormData): Promise<ProspectState> {
  const actor = await requireConsoleUser("owner");
  const id = text(formData, "id");
  const stage = text(formData, "stage");
  const lostReason = text(formData, "lostReason");
  if (!(PROSPECT_STAGES as readonly string[]).includes(stage)) return { error: "Étape invalide." };
  if (stage === "PERDU" && lostReason.length < 3) return { error: "Indiquez le motif de perte." };
  const current = await prisma.prospect.findUnique({ where: { id }, select: { stage: true } });
  if (!current) return { error: "Prospect introuvable." };
  await prisma.prospect.update({
    where: { id },
    data: {
      stage: stage as (typeof PROSPECT_STAGES)[number],
      nextAction: text(formData, "nextAction") || null,
      nextActionAt: text(formData, "nextActionAt") ? new Date(text(formData, "nextActionAt")) : null,
      lostReason: stage === "PERDU" ? lostReason : null,
    },
  });
  await logConsoleAudit({ actorId: actor.id, orgId: actor.orgId, action: "console.prospect_updated", entityType: "Prospect", entityId: id, before: { stage: current.stage }, after: { stage } });
  revalidatePath("/console/prospects");
  return { success: true };
}

/**
 * Convertit un prospect gagné en entreprise : crée l'entreprise et l'invitation
 * de l'administrateur avec les informations déjà saisies.
 */
export async function convertProspectAction(_prev: ProspectState, formData: FormData): Promise<ProspectState> {
  const actor = await requireConsoleUser("owner");
  const id = text(formData, "id");
  const p = await prisma.prospect.findUnique({ where: { id } });
  if (!p) return { error: "Prospect introuvable." };
  if (p.companyId) return { error: "Ce prospect est déjà converti." };
  const email = p.contactEmail ? decryptDataUrl(p.contactEmail) : "";
  const name = p.contactName ? decryptDataUrl(p.contactName) : "";
  if (!email || !name) return { error: "Il faut un nom et un e-mail de contact pour créer l'administrateur." };

  const fd = new FormData();
  fd.set("orgName", p.companyName);
  fd.set("adminName", name);
  fd.set("adminEmail", email);
  fd.set("plan", "BASIC");
  if (p.sector) fd.set("sector", p.sector);
  if (p.city) fd.set("address", p.city);
  const created = await createCompanyAction({}, fd);
  if (!created.success || !created.id) return { error: created.error ?? "Création de l'entreprise impossible." };

  await prisma.prospect.update({ where: { id }, data: { stage: "GAGNE", companyId: created.id, lostReason: null } });
  await logConsoleAudit({ actorId: actor.id, orgId: created.id, action: "console.prospect_converted", entityType: "Prospect", entityId: id, after: { companyId: created.id } });
  revalidatePath("/console/prospects");
  return { success: true, message: "Entreprise créée et invitation envoyée à l'administrateur." };
}
