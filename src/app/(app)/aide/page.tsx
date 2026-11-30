import { requireUser } from "@/lib/guard";
import { prisma } from "@/lib/prisma";
import { createTicketAction } from "@/app/actions/tickets";
import ConsoleForm from "@/app/console/(secure)/entreprises/ConsoleForm";

const STATUS_LABELS = { OPEN: "Ouvert", IN_PROGRESS: "En cours", CLOSED: "Clôturé" } as const;

export default async function AidePage() {
  const user = await requireUser(["ADMIN", "RESPONSABLE"]);
  const tickets = await prisma.ticket.findMany({
    where: { orgId: user.orgId },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: {
      id: true,
      subject: true,
      status: true,
      createdAt: true,
      replies: { orderBy: { createdAt: "asc" }, select: { id: true, body: true, createdAt: true } },
    },
  });

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-4">
      <h1 className="text-xl font-bold">Aide et support</h1>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-3 font-semibold">Ouvrir un ticket</h2>
        <ConsoleForm action={createTicketAction} submitLabel="Envoyer la demande">
          <label className="block space-y-1 text-sm">
            <span className="text-muted">Sujet</span>
            <input name="subject" required maxLength={120} className="w-full rounded-xl border border-border px-3 py-2 text-sm" />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="text-muted">Votre demande</span>
            <textarea name="body" required maxLength={4000} rows={4} className="w-full rounded-xl border border-border px-3 py-2 text-sm" />
          </label>
        </ConsoleForm>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-3 font-semibold">Mes demandes</h2>
        {tickets.length === 0 ? (
          <p className="text-sm text-muted">Aucune demande.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {tickets.map((t) => (
              <li key={t.id} className="space-y-2 py-3">
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="font-medium">{t.subject}</span>
                  <span className="text-xs text-muted">{STATUS_LABELS[t.status]} · {t.createdAt.toLocaleDateString("fr-FR")}</span>
                </div>
                {t.replies.map((r) => (
                  <p key={r.id} className="rounded-lg bg-navy-50 px-3 py-2 text-xs">
                    <span className="font-semibold">Manguifi :</span> {r.body}
                  </p>
                ))}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
