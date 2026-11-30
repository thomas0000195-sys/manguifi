"use server";

import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/guard";
import { sendSupportTicketEmail } from "@/lib/email";
import { revalidatePath } from "next/cache";

export type TicketFormState = { error?: string; success?: boolean };

/** Un administrateur ouvre un ticket de support pour son entreprise. */
export async function createTicketAction(_prev: TicketFormState, formData: FormData): Promise<TicketFormState> {
  const user = await requireUser(["ADMIN", "RESPONSABLE"]);
  const subject = String(formData.get("subject") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();

  if (subject.length < 3) return { error: "Indiquez un sujet (3 caractères minimum)." };
  if (subject.length > 120) return { error: "Le sujet ne doit pas dépasser 120 caractères." };
  if (body.length < 10) return { error: "Décrivez votre demande (10 caractères minimum)." };
  if (body.length > 4000) return { error: "Le message est trop long (4000 caractères maximum)." };

  await prisma.ticket.create({
    data: { orgId: user.orgId, createdById: user.id, subject, body, priority: "NORMAL" },
  });
  // L'e-mail ne contient pas le corps du ticket : le détail reste dans la console.
  await sendSupportTicketEmail({ orgName: user.org.name, subject, priority: "NORMAL" });

  revalidatePath("/aide");
  return { success: true };
}
