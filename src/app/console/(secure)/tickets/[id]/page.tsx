import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { updateTicketAction, replyTicketAction } from "@/app/actions/console-tickets";
import ConsoleForm from "../../entreprises/ConsoleForm";
import { Field, inputClass } from "../../entreprises/formParts";

export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ticket = await prisma.ticket.findUnique({
    where: { id },
    include: {
      org: { select: { id: true, name: true } },
      replies: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!ticket) notFound();

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <Link href="/console/tickets" className="text-sm text-muted underline">← Tickets</Link>
        <h1 className="mt-2 text-xl font-bold">{ticket.subject}</h1>
        <p className="text-sm text-muted">
          <Link href={`/console/entreprises/${ticket.org.id}`} className="underline">{ticket.org.name}</Link>
          {" · ouvert le "}{ticket.createdAt.toLocaleString("fr-FR")}
        </p>
      </div>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-2 font-semibold">Demande</h2>
        <p className="whitespace-pre-line text-sm">{ticket.body}</p>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-3 font-semibold">Réponses</h2>
        {ticket.replies.length === 0 ? (
          <p className="text-sm text-muted">Pas encore de réponse.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {ticket.replies.map((r) => (
              <li key={r.id} className="rounded-lg bg-navy-50 p-3">
                <p className="whitespace-pre-line">{r.body}</p>
                <p className="mt-1 text-xs text-muted">{r.createdAt.toLocaleString("fr-FR")}</p>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4">
          <ConsoleForm action={replyTicketAction} submitLabel="Répondre" hidden={{ ticketId: ticket.id }}>
            <Field label="Votre réponse">
              <textarea name="body" required maxLength={4000} rows={3} className={inputClass} />
            </Field>
          </ConsoleForm>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-3 font-semibold">Statut et priorité</h2>
        <ConsoleForm action={updateTicketAction} submitLabel="Enregistrer" hidden={{ ticketId: ticket.id }}>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Statut">
              <select name="status" defaultValue={ticket.status} className={inputClass}>
                <option value="OPEN">Ouvert</option>
                <option value="IN_PROGRESS">En cours</option>
                <option value="CLOSED">Clôturé</option>
              </select>
            </Field>
            <Field label="Priorité">
              <select name="priority" defaultValue={ticket.priority} className={inputClass}>
                <option value="LOW">Basse</option>
                <option value="NORMAL">Normale</option>
                <option value="HIGH">Haute</option>
              </select>
            </Field>
          </div>
        </ConsoleForm>
      </section>
    </div>
  );
}
