import { requireUser } from "@/lib/guard";
import { prisma } from "@/lib/prisma";
import ConsoleForm from "@/app/console/(secure)/entreprises/ConsoleForm";
import { submitFeatureRequestAction } from "@/app/actions/retours";

const STATUS: Record<string, string> = { A_L_ETUDE: "À l'étude", PREVUE: "Prévue", LIVREE: "Livrée" };

/** Demandes de fonctionnalités : l'administrateur propose, et suit le statut de ses demandes. */
export default async function DemandesPage() {
  const user = await requireUser(["ADMIN", "RESPONSABLE"]);
  const mine = await prisma.featureRequest.findMany({ where: { orgId: user.orgId }, orderBy: { createdAt: "desc" }, take: 20, select: { id: true, title: true, status: true, createdAt: true } });
  return (
    <div className="mx-auto max-w-md space-y-4 p-4">
      <h1 className="text-xl font-bold">Proposer une fonctionnalité</h1>
      <ConsoleForm action={submitFeatureRequestAction} submitLabel="Envoyer la demande">
        <label className="block space-y-1 text-sm">
          <span className="text-muted">Titre</span>
          <input name="title" required minLength={3} maxLength={120} className="w-full rounded-xl border border-border px-3 py-2 text-sm" />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="text-muted">Détail (facultatif)</span>
          <textarea name="body" rows={3} maxLength={1000} className="w-full rounded-xl border border-border px-3 py-2 text-sm" />
        </label>
      </ConsoleForm>
      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-2 font-semibold">Mes demandes</h2>
        <ul className="divide-y divide-border text-sm">
          {mine.map((m) => <li key={m.id} className="flex justify-between py-2"><span>{m.title}</span><span className="text-xs text-muted">{STATUS[m.status] ?? m.status}</span></li>)}
          {mine.length === 0 && <li className="py-2 text-muted">Aucune demande.</li>}
        </ul>
      </section>
    </div>
  );
}
