"use server";

import { prisma } from "@/lib/prisma";
import { requireConsoleUser } from "@/lib/console/guard";
import { logConsoleAudit } from "@/lib/console/consoleAudit";
import { runSubscriptionJob } from "@/lib/console/subscriptionJob";
import { parseOrgIds } from "@/lib/announcements";
import { revalidatePath } from "next/cache";

export type ConsoleOpsState = { error?: string; success?: boolean; message?: string };

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

/** Lance la tâche des abonnements maintenant, sans attendre le cron de nuit. */
export async function runSubscriptionJobNowAction(): Promise<ConsoleOpsState> {
  const actor = await requireConsoleUser("owner");
  const report = await runSubscriptionJob();
  await logConsoleAudit({
    actorId: actor.id,
    orgId: actor.orgId,
    action: "console.job_run_manually",
    entityType: "Job",
    entityId: "abonnements",
    after: report,
  });
  const summary = `Essais expirés : ${report.trialsExpired} · impayés : ${report.unpaid} · offres fondateurs terminées : ${report.founderEnded} · rappels envoyés : ${report.reminders}`;
  return { success: true, message: summary };
}

/** Crée une bannière d'annonce : période et ciblage (vide = toutes les entreprises). */
export async function createAnnouncementAction(_prev: ConsoleOpsState, formData: FormData): Promise<ConsoleOpsState> {
  const actor = await requireConsoleUser("owner");
  const message = text(formData, "message");
  const startsAt = new Date(text(formData, "startsAt"));
  const endsAt = new Date(text(formData, "endsAt"));
  const orgIds = parseOrgIds(text(formData, "orgIds"));

  if (message.length < 5) return { error: "Le message est trop court." };
  if (message.length > 300) return { error: "Le message ne doit pas dépasser 300 caractères." };
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) return { error: "Dates invalides." };
  if (endsAt <= startsAt) return { error: "La fin doit être après le début." };

  if (orgIds.length > 0) {
    const found = await prisma.organization.count({ where: { id: { in: orgIds } } });
    if (found !== orgIds.length) return { error: "Un ou plusieurs identifiants d'entreprise sont inconnus." };
  }

  const announcement = await prisma.announcement.create({
    data: { message, startsAt, endsAt, orgIds, createdById: actor.id },
  });
  await logConsoleAudit({
    actorId: actor.id,
    orgId: actor.orgId,
    action: "console.announcement_created",
    entityType: "Announcement",
    entityId: announcement.id,
    after: { message, startsAt, endsAt, scope: orgIds.length === 0 ? "toutes" : orgIds },
  });
  revalidatePath("/console/communication");
  return { success: true };
}

/** Termine une annonce maintenant. La ligne est conservée. */
export async function endAnnouncementAction(_prev: ConsoleOpsState, formData: FormData): Promise<ConsoleOpsState> {
  const actor = await requireConsoleUser("owner");
  const id = text(formData, "id");
  const current = await prisma.announcement.findUnique({ where: { id }, select: { endsAt: true } });
  if (!current) return { error: "Annonce introuvable." };
  if (current.endsAt <= new Date()) return { error: "Cette annonce est déjà terminée." };

  await prisma.announcement.update({ where: { id }, data: { endsAt: new Date() } });
  await logConsoleAudit({
    actorId: actor.id,
    orgId: actor.orgId,
    action: "console.announcement_ended",
    entityType: "Announcement",
    entityId: id,
    before: { endsAt: current.endsAt },
  });
  revalidatePath("/console/communication");
  return { success: true };
}
