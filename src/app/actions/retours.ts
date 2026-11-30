"use server";

import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/guard";
import { requireConsoleUser } from "@/lib/console/guard";
import { logConsoleAudit } from "@/lib/console/consoleAudit";
import { revalidatePath } from "next/cache";

export type RetourState = { error?: string; success?: boolean };

export const CANCEL_REASONS = ["PRIX", "COMPLEXITE", "FONCTIONNALITE_MANQUANTE", "CONCURRENT", "FERMETURE", "AUTRE"] as const;
export const FEATURE_STATUSES = ["A_L_ETUDE", "PREVUE", "LIVREE"] as const;

/** Résiliation d'un abonnement. Le motif est obligatoire et alimente les statistiques. */
export async function cancelSubscriptionAction(_prev: RetourState, formData: FormData): Promise<RetourState> {
  const actor = await requireConsoleUser("billing");
  const orgId = String(formData.get("orgId") ?? "");
  const reason = String(formData.get("reason") ?? "");
  const detail = String(formData.get("detail") ?? "").trim();
  if (!(CANCEL_REASONS as readonly string[]).includes(reason)) return { error: "Motif de résiliation obligatoire." };
  if (reason === "AUTRE" && detail.length < 3) return { error: "Précisez le motif (autre)." };
  const sub = await prisma.subscription.findUnique({ where: { orgId }, select: { id: true, status: true } });
  if (!sub) return { error: "Aucun abonnement pour cette entreprise." };
  if (sub.status === "RESILIE") return { error: "Cet abonnement est déjà résilié." };
  const stored = reason === "AUTRE" ? `AUTRE : ${detail}` : reason;
  await prisma.subscription.update({ where: { orgId }, data: { status: "RESILIE", cancelReason: stored } });
  await logConsoleAudit({ actorId: actor.id, orgId, action: "console.subscription_cancelled", entityType: "Subscription", entityId: sub.id, before: { status: sub.status }, after: { status: "RESILIE", reason: stored } });
  revalidatePath("/console/retours");
  return { success: true };
}

/** Change le statut d'une demande de fonctionnalité. */
export async function setFeatureStatusAction(_prev: RetourState, formData: FormData): Promise<RetourState> {
  const actor = await requireConsoleUser("owner");
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!(FEATURE_STATUSES as readonly string[]).includes(status)) return { error: "Statut invalide." };
  const current = await prisma.featureRequest.findUnique({ where: { id }, select: { orgId: true, status: true } });
  if (!current) return { error: "Demande introuvable." };
  await prisma.featureRequest.update({ where: { id }, data: { status } });
  await logConsoleAudit({ actorId: actor.id, orgId: current.orgId, action: "console.feature_status", entityType: "FeatureRequest", entityId: id, before: { status: current.status }, after: { status } });
  revalidatePath("/console/retours");
  return { success: true };
}

/** Avis d'un administrateur : note de 0 à 10 et commentaire facultatif. */
export async function submitNpsAction(_prev: RetourState, formData: FormData): Promise<RetourState> {
  const user = await requireUser(["ADMIN", "RESPONSABLE"]);
  const score = Number(formData.get("score"));
  const comment = String(formData.get("comment") ?? "").trim().slice(0, 500);
  if (!Number.isInteger(score) || score < 0 || score > 10) return { error: "Note entre 0 et 10." };
  await prisma.npsResponse.create({ data: { orgId: user.orgId, score, comment: comment || null } });
  return { success: true };
}

/** Demande de fonctionnalité depuis l'application. */
export async function submitFeatureRequestAction(_prev: RetourState, formData: FormData): Promise<RetourState> {
  const user = await requireUser(["ADMIN", "RESPONSABLE"]);
  const title = String(formData.get("title") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim().slice(0, 1000);
  if (title.length < 3) return { error: "Décrivez la fonctionnalité (3 caractères minimum)." };
  await prisma.featureRequest.create({ data: { orgId: user.orgId, title: title.slice(0, 120), body: body || null } });
  revalidatePath("/demandes");
  return { success: true };
}
