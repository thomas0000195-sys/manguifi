import { notFound } from "next/navigation";
import { requireConsoleUser } from "@/lib/console/guard";
import { prisma } from "@/lib/prisma";
import { npsScore } from "@/lib/console/segments";
import { cancelSubscriptionAction, setFeatureStatusAction } from "@/app/actions/retours";
import { CANCEL_REASONS, FEATURE_STATUSES } from "@/lib/console/enums";
import ConsoleForm from "../entreprises/ConsoleForm";
import { Field, inputClass } from "../entreprises/formParts";

const REASON_LABEL: Record<string, string> = { PRIX: "Prix", COMPLEXITE: "Complexité", FONCTIONNALITE_MANQUANTE: "Fonctionnalité manquante", CONCURRENT: "Concurrent", FERMETURE: "Fermeture de l'entreprise", AUTRE: "Autre" };

export default async function RetoursPage() {
  await requireConsoleUser("billing").catch(() => notFound());
  const [nps, cancellations, features] = await Promise.all([
    prisma.npsResponse.findMany({ select: { score: true } }),
    prisma.subscription.findMany({ where: { status: "RESILIE", cancelReason: { not: null } }, select: { cancelReason: true } }),
    prisma.featureRequest.findMany({ orderBy: { createdAt: "desc" }, take: 200, select: { id: true, title: true, status: true, orgId: true } }),
  ]);

  // Regroupement manuel des demandes : même titre (sans casse) = une même fonctionnalité.
  const groups = new Map<string, { title: string; ids: string[]; orgs: Set<string>; status: string }>();
  for (const f of features) {
    const key = f.title.trim().toLowerCase();
    const g = groups.get(key) ?? { title: f.title, ids: [], orgs: new Set<string>(), status: f.status };
    g.ids.push(f.id);
    g.orgs.add(f.orgId);
    groups.set(key, g);
  }

  const reasons = new Map<string, number>();
  for (const c of cancellations) {
    const key = (c.cancelReason ?? "").startsWith("AUTRE") ? "AUTRE" : (c.cancelReason ?? "");
    reasons.set(key, (reasons.get(key) ?? 0) + 1);
  }

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-xl font-bold">Retours clients</h1>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-1 font-semibold">Satisfaction (NPS, depuis le lancement)</h2>
        <p className="text-sm">Score : {npsScore(nps.map((n) => n.score)) ?? "—"} · réponses : {nps.length}</p>
        <p className="mt-1 text-xs text-muted">Promoteurs (9-10) moins détracteurs (0-6). Sans réponse, pas de score.</p>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-2 font-semibold">Motifs de résiliation</h2>
        <ul className="space-y-1 text-sm">
          {[...reasons.entries()].map(([k, v]) => <li key={k}>{REASON_LABEL[k] ?? k} : {v}</li>)}
          {reasons.size === 0 && <li className="text-muted">Aucune résiliation enregistrée.</li>}
        </ul>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-1 font-semibold">Résilier un abonnement</h2>
        <p className="mb-3 text-xs text-muted">Le motif est obligatoire. L&apos;identifiant se copie depuis la fiche de l&apos;entreprise.</p>
        <ConsoleForm action={cancelSubscriptionAction} submitLabel="Résilier" danger>
          <div className="grid gap-3 md:grid-cols-3">
            <Field label="Identifiant de l'entreprise"><input name="orgId" required className={inputClass} /></Field>
            <Field label="Motif *">
              <select name="reason" className={inputClass}>
                {CANCEL_REASONS.map((r) => <option key={r} value={r}>{REASON_LABEL[r]}</option>)}
              </select>
            </Field>
            <Field label="Précision (si autre)"><input name="detail" className={inputClass} /></Field>
          </div>
        </ConsoleForm>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-2 font-semibold">Demandes de fonctionnalités (regroupées par titre)</h2>
        <ul className="divide-y divide-border text-sm">
          {[...groups.values()].sort((a, b) => b.orgs.size - a.orgs.size).map((g) => (
            <li key={g.title.toLowerCase()} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>{g.title} · {g.orgs.size} entreprise(s)</span>
              <ConsoleForm action={setFeatureStatusAction} submitLabel="Changer le statut" hidden={{ id: g.ids[0] }}>
                <select name="status" defaultValue={g.status} className={inputClass}>
                  {FEATURE_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </ConsoleForm>
            </li>
          ))}
          {groups.size === 0 && <li className="py-2 text-muted">Aucune demande.</li>}
        </ul>
      </section>
    </div>
  );
}
