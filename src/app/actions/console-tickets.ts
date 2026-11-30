"use server";

import { prisma } from "@/lib/prisma";
import { requireConsoleUser } from "@/lib/console/guard";
import { logConsoleAudit } from "@/lib/console/consoleAudit";
import { revalidatePath } from "next/cache";

export type ConsoleTicketState = { error?: string; success?: boolean };

const STATUSES = ["OPEN", "IN_PROGRESS", "CLOSED"] as const;
const PRIORITIES = ["LOW", "NORMAL", "HIGH"] as const;

/** Met à jour le statut et la priorité d'un ticket. */
export async function updateTicketAction(_prev: ConsoleTicketState, formData: FormData): Promise<ConsoleTicketState> {
  const actor = await requireConsoleUser("support");
  const id = String(formData.get("ticketId") ?? "");
  const status = String(formData.get("status") ?? "");
  const priority = String(formData.get("priority") ?? "");
  if (!(STATUSES as readonly string[]).includes(status)) return { error: "Statut invalide." };
  if (!(PRIORITIES as readonly string[]).includes(priority)) return { error: "Priorité invalide." };

  const before = await prisma.ticket.findUnique({ where: { id }, select: { orgId: true, status: true, priority: true } });
  if (!before) return { error: "Ticket introuvable." };

  await prisma.ticket.update({
    where: { id },
    data: { status: status as (typeof STATUSES)[number], priority: priority as (typeof PRIORITIES)[number] },
  });
  await logConsoleAudit({
    actorId: actor.id,
    orgId: before.orgId,
    action: "console.ticket_updated",
    entityType: "Ticket",
    entityId: id,
    before: { status: before.status, priority: before.priority },
    after: { status, priority },
  });
  revalidatePath(`/console/tickets/${id}`);
  revalidatePath("/console/tickets");
  return { success: true };
}

/** Répond à un ticket. La réponse est visible par l'administrateur de l'entreprise. */
export async function replyTicketAction(_prev: ConsoleTicketState, formData: FormData): Promise<ConsoleTicketState> {
  const actor = await requireConsoleUser("support");
  const id = String(formData.get("ticketId") ?? "");
  const body = String(formData.get("body") ?? "").trim();
  if (body.length < 2) return { error: "La réponse est vide." };
  if (body.length > 4000) return { error: "La réponse est trop longue (4000 caractères maximum)." };

  const ticket = await prisma.ticket.findUnique({ where: { id }, select: { orgId: true, status: true } });
  if (!ticket) return { error: "Ticket introuvable." };

  const reply = await prisma.ticketReply.create({ data: { ticketId: id, authorId: actor.id, body } });
  if (ticket.status === "OPEN") {
    await prisma.ticket.update({ where: { id }, data: { status: "IN_PROGRESS" } });
  }
  await logConsoleAudit({
    actorId: actor.id,
    orgId: ticket.orgId,
    action: "console.ticket_replied",
    entityType: "TicketReply",
    entityId: reply.id,
    after: { ticketId: id },
  });
  revalidatePath(`/console/tickets/${id}`);
  return { success: true };
}
