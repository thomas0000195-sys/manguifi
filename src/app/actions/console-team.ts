"use server";

import { prisma } from "@/lib/prisma";
import { requireConsoleUser } from "@/lib/console/guard";
import { logConsoleAudit } from "@/lib/console/consoleAudit";
import { encryptDataUrl, hashEmail } from "@/lib/crypto";
import { isPlausibleEmail } from "@/lib/email";
import { revalidatePath } from "next/cache";

export type ConsoleTeamState = { error?: string; success?: boolean };

const SUB_ROLES = ["SUPPORT", "FINANCE"] as const;

/**
 * Ajoute un membre à l'équipe de la console. Il se connecte ensuite avec un code
 * envoyé par e-mail, puis active son second facteur (TOTP), comme le propriétaire.
 */
export async function createConsoleMemberAction(_prev: ConsoleTeamState, formData: FormData): Promise<ConsoleTeamState> {
  const actor = await requireConsoleUser("owner");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const subRole = String(formData.get("subRole") ?? "");

  if (!isPlausibleEmail(email)) return { error: "Adresse e-mail invalide." };
  if (!(SUB_ROLES as readonly string[]).includes(subRole)) return { error: "Rôle invalide : SUPPORT ou FINANCE." };

  const emailHash = hashEmail(email);
  if (await prisma.user.findUnique({ where: { emailHash } })) {
    return { error: "Cette adresse est déjà utilisée sur Manguifi." };
  }

  const member = await prisma.user.create({
    data: {
      orgId: actor.orgId,
      email: encryptDataUrl(email),
      emailHash,
      role: "SUPER_ADMIN",
      consoleSubRole: subRole as (typeof SUB_ROLES)[number],
      passwordHash: null,
    },
  });
  await logConsoleAudit({
    actorId: actor.id,
    orgId: actor.orgId,
    action: "console.member_created",
    entityType: "User",
    entityId: member.id,
    after: { subRole },
  });
  revalidatePath("/console/equipe");
  return { success: true };
}

/** Désactive ou réactive un membre. Le propriétaire ne peut pas se désactiver lui-même. */
export async function setConsoleMemberBlockedAction(_prev: ConsoleTeamState, formData: FormData): Promise<ConsoleTeamState> {
  const actor = await requireConsoleUser("owner");
  const memberId = String(formData.get("memberId") ?? "");
  const block = formData.get("block") === "true";

  const member = await prisma.user.findUnique({ where: { id: memberId }, select: { id: true, role: true, consoleSubRole: true, blockedAt: true, orgId: true } });
  if (!member || member.role !== "SUPER_ADMIN") return { error: "Membre introuvable." };
  if (member.id === actor.id) return { error: "Vous ne pouvez pas modifier votre propre accès." };
  if (!member.consoleSubRole) return { error: "Le propriétaire ne se désactive pas depuis cette page." };

  await prisma.user.update({ where: { id: member.id }, data: { blockedAt: block ? new Date() : null } });
  await logConsoleAudit({
    actorId: actor.id,
    orgId: actor.orgId,
    action: block ? "console.member_blocked" : "console.member_unblocked",
    entityType: "User",
    entityId: member.id,
    before: { blocked: !!member.blockedAt },
    after: { blocked: block },
  });
  revalidatePath("/console/equipe");
  return { success: true };
}
