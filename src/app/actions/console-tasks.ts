"use server";

import { prisma } from "@/lib/prisma";
import { requireConsoleUser } from "@/lib/console/guard";
import { logConsoleAudit } from "@/lib/console/consoleAudit";
import { revalidatePath } from "next/cache";

export type TaskState = { error?: string; success?: boolean };

/** Tâche de suivi du fondateur, éventuellement liée à une entreprise. */
export async function createFounderTaskAction(_prev: TaskState, formData: FormData): Promise<TaskState> {
  const actor = await requireConsoleUser("owner");
  const title = String(formData.get("title") ?? "").trim();
  const companyId = String(formData.get("companyId") ?? "").trim() || null;
  const dueRaw = String(formData.get("dueDate") ?? "").trim();
  if (title.length < 3) return { error: "Décrivez la tâche (3 caractères minimum)." };
  if (title.length > 200) return { error: "La tâche ne doit pas dépasser 200 caractères." };
  const dueDate = dueRaw ? new Date(dueRaw) : null;
  if (dueDate && Number.isNaN(dueDate.getTime())) return { error: "Date d'échéance invalide." };
  const task = await prisma.founderTask.create({ data: { title, companyId, dueDate } });
  await logConsoleAudit({ actorId: actor.id, orgId: actor.orgId, action: "console.task_created", entityType: "FounderTask", entityId: task.id, after: { companyId, dueDate } });
  revalidatePath("/console/clients");
  return { success: true };
}

/** Marque une tâche comme faite (ou la remet en cours). */
export async function setFounderTaskDoneAction(_prev: TaskState, formData: FormData): Promise<TaskState> {
  const actor = await requireConsoleUser("owner");
  const id = String(formData.get("id") ?? "");
  const done = formData.get("done") === "true";
  const current = await prisma.founderTask.findUnique({ where: { id }, select: { done: true } });
  if (!current) return { error: "Tâche introuvable." };
  await prisma.founderTask.update({ where: { id }, data: { done } });
  await logConsoleAudit({ actorId: actor.id, orgId: actor.orgId, action: "console.task_updated", entityType: "FounderTask", entityId: id, before: { done: current.done }, after: { done } });
  revalidatePath("/console/clients");
  return { success: true };
}
