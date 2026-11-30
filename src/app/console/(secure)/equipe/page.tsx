import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireConsoleUser } from "@/lib/console/guard";
import { decryptDataUrl } from "@/lib/crypto";
import { maskEmailAddress } from "@/lib/console/mask";
import { createConsoleMemberAction, setConsoleMemberBlockedAction } from "@/app/actions/console-team";
import ConsoleForm from "../entreprises/ConsoleForm";
import { Field, inputClass } from "../entreprises/formParts";

const SUB_LABELS: Record<string, string> = { SUPPORT: "Support", FINANCE: "Finance" };

export default async function EquipePage({ searchParams }: { searchParams: Promise<{ x?: string }> }) {
  await searchParams;
  // Réservé au propriétaire : un membre support ou finance n'a pas accès à cette page.
  await requireConsoleUser("owner").catch(() => notFound());
  const members = await prisma.user.findMany({
    where: { role: "SUPER_ADMIN" },
    orderBy: { createdAt: "asc" },
    select: { id: true, email: true, consoleSubRole: true, blockedAt: true, totpEnabledAt: true },
  });

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-xl font-bold">Équipe de la console</h1>
      <p className="text-sm text-muted">
        Le propriétaire a tous les droits. Le support gère les utilisateurs, les tickets et les erreurs. La finance gère les abonnements,
        les paiements et les factures. Un membre se connecte avec un code envoyé par e-mail, puis active son second facteur.
      </p>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-3 font-semibold">Ajouter un membre</h2>
        <ConsoleForm action={createConsoleMemberAction} submitLabel="Ajouter le membre">
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="E-mail *"><input name="email" type="email" required className={inputClass} /></Field>
            <Field label="Rôle *">
              <select name="subRole" defaultValue="SUPPORT" className={inputClass}>
                <option value="SUPPORT">Support</option>
                <option value="FINANCE">Finance</option>
              </select>
            </Field>
          </div>
        </ConsoleForm>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-3 font-semibold">Membres</h2>
        <ul className="divide-y divide-border text-sm">
          {members.map((m) => {
            const isOwner = !m.consoleSubRole;
            return (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-medium">{m.email ? maskEmailAddress(decryptDataUrl(m.email)) : "—"}</p>
                  <p className="text-xs text-muted">
                    {isOwner ? "Propriétaire" : SUB_LABELS[m.consoleSubRole ?? ""]}
                    {" · "}{m.totpEnabledAt ? "second facteur actif" : "second facteur à activer"}
                    {m.blockedAt ? " · désactivé" : ""}
                  </p>
                </div>
                {!isOwner && (
                  <ConsoleForm
                    action={setConsoleMemberBlockedAction}
                    submitLabel={m.blockedAt ? "Réactiver" : "Désactiver"}
                    hidden={{ memberId: m.id, block: m.blockedAt ? "false" : "true" }}
                    danger={!m.blockedAt}
                  />
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
