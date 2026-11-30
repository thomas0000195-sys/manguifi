"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireConsoleUser } from "@/lib/console/guard";
import { logConsoleAudit } from "@/lib/console/consoleAudit";
import { readViewAs, startViewAsCookie, VIEWAS_MINUTES } from "@/lib/console/viewAs";

export type ViewAsState = { error?: string };

/**
 * Ouvre une session « voir en tant que » sur l'administrateur principal de
 * l'entreprise. Lecture seule, 30 minutes, tracée dans le journal.
 */
export async function startViewAsAction(_prev: ViewAsState, formData: FormData): Promise<ViewAsState> {
  const actor = await requireConsoleUser("support");
  const orgId = String(formData.get("orgId") ?? "");

  if (await readViewAs()) return { error: "Une session « voir en tant que » est déjà ouverte. Quittez-la d'abord." };

  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    select: { id: true, name: true, suspendedAt: true, deletedAt: true, isDemo: true },
  });
  if (!org) return { error: "Entreprise introuvable." };
  if (org.suspendedAt || org.deletedAt) {
    return { error: "Entreprise suspendue ou archivée : la session ne peut pas être ouverte." };
  }

  const admin = await prisma.user.findFirst({
    where: { orgId, role: "ADMIN", blockedAt: null },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  if (!admin) return { error: "Aucun administrateur actif dans cette entreprise." };

  await startViewAsCookie({ userId: admin.id, orgId, actorId: actor.id });
  await logConsoleAudit({
    actorId: actor.id,
    orgId,
    action: "console.view_as_started",
    entityType: "Organization",
    entityId: orgId,
    after: { minutes: VIEWAS_MINUTES, asUserId: admin.id, companyName: org.name },
  });
  redirect("/dashboard");
}
