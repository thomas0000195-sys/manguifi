"use server";

import { prisma } from "@/lib/prisma";
import { requireConsoleUser } from "@/lib/console/guard";
import { logConsoleAudit } from "@/lib/console/consoleAudit";
import { revalidatePath } from "next/cache";

export type SecurityState = { error?: string; success?: boolean };

/** Révoque les sessions d'une entreprise (ou de toutes, avec la phrase de confirmation). */
export async function revokeSessionsAction(_prev: SecurityState, formData: FormData): Promise<SecurityState> {
  const actor = await requireConsoleUser("owner");
  const scope = String(formData.get("scope") ?? "");
  const orgId = String(formData.get("orgId") ?? "");
  const confirmation = String(formData.get("confirmation") ?? "").trim();
  const now = new Date();

  if (scope === "org") {
    const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { name: true } });
    if (!org) return { error: "Entreprise introuvable." };
    if (confirmation !== `REVOQUER ${org.name}`) return { error: `Pour confirmer, saisissez exactement : REVOQUER ${org.name}` };
    await prisma.organization.update({ where: { id: orgId }, data: { sessionsRevokedAt: now } });
    await logConsoleAudit({ actorId: actor.id, orgId, action: "console.sessions_revoked", entityType: "Organization", entityId: orgId, after: { scope: "org" } });
  } else if (scope === "all") {
    if (confirmation !== "REVOQUER TOUT") return { error: "Pour confirmer, saisissez exactement : REVOQUER TOUT" };
    await prisma.organization.updateMany({ data: { sessionsRevokedAt: now } });
    await logConsoleAudit({ actorId: actor.id, orgId: actor.orgId, action: "console.sessions_revoked", entityType: "Organization", entityId: "all", after: { scope: "all" } });
  } else {
    return { error: "Portée inconnue." };
  }
  revalidatePath("/console/securite");
  return { success: true };
}
