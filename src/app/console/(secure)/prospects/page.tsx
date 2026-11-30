import { notFound } from "next/navigation";
import { requireConsoleUser } from "@/lib/console/guard";
import { prisma } from "@/lib/prisma";
import { decryptDataUrl } from "@/lib/crypto";
import { createProspectAction, updateProspectAction, convertProspectAction } from "@/app/actions/console-prospects";
import { PROSPECT_STAGES, PROSPECT_SOURCES } from "@/lib/console/enums";
import ConsoleForm from "../entreprises/ConsoleForm";
import { Field, inputClass } from "../entreprises/formParts";

const STAGE_LABEL: Record<string, string> = {
  A_CONTACTER: "À contacter", CONTACTE: "Contacté", DEMO_PLANIFIEE: "Démo planifiée", DEMO_FAITE: "Démo faite",
  ESSAI: "Essai", GAGNE: "Gagné", PERDU: "Perdu",
};
const SOURCE_LABEL: Record<string, string> = {
  BOUCHE_A_OREILLE: "Bouche-à-oreille", LINKEDIN: "LinkedIn", TERRAIN: "Terrain", PARRAINAGE: "Parrainage", PARTENAIRE: "Partenaire", SITE_WEB: "Site web",
};

const safe = (v: string | null) => {
  if (!v) return null;
  try { return decryptDataUrl(v); } catch { return null; }
};

export default async function ProspectsPage() {
  await requireConsoleUser("owner").catch(() => notFound());
  const prospects = await prisma.prospect.findMany({ orderBy: [{ nextActionAt: "asc" }, { createdAt: "desc" }], take: 300 });
  const now = new Date();
  const open = prospects.filter((p) => p.stage !== "GAGNE" && p.stage !== "PERDU");
  const pipelineValue = open.reduce((s, p) => s + (p.monthlyValue ?? 0), 0);
  const dueActions = open.filter((p) => p.nextActionAt && p.nextActionAt <= now);
  const won = prospects.filter((p) => p.stage === "GAGNE").length;
  const lost = prospects.filter((p) => p.stage === "PERDU").length;
  const conversion = won + lost > 0 ? Math.round((won / (won + lost)) * 100) : null;

  return (
    <div className="max-w-5xl space-y-6">
      <h1 className="text-xl font-bold">Prospects</h1>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-2xl border border-border bg-surface p-4"><p className="text-xs text-muted">Pipeline (valeur mensuelle)</p><p className="text-lg font-bold">{pipelineValue.toLocaleString("fr-FR")} FCFA</p></div>
        <div className="rounded-2xl border border-border bg-surface p-4"><p className="text-xs text-muted">Prospects ouverts</p><p className="text-lg font-bold">{open.length}</p></div>
        <div className="rounded-2xl border border-border bg-surface p-4"><p className="text-xs text-muted">Actions à faire</p><p className="text-lg font-bold">{dueActions.length}</p></div>
        <div className="rounded-2xl border border-border bg-surface p-4"><p className="text-xs text-muted">Taux de gain</p><p className="text-lg font-bold">{conversion === null ? "—" : `${conversion} %`}</p></div>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-3 font-semibold">Ajouter un prospect</h2>
        <ConsoleForm action={createProspectAction} submitLabel="Ajouter le prospect">
          <div className="grid gap-3 md:grid-cols-3">
            <Field label="Entreprise *"><input name="companyName" required className={inputClass} /></Field>
            <Field label="Secteur"><input name="sector" className={inputClass} /></Field>
            <Field label="Ville"><input name="city" className={inputClass} /></Field>
            <Field label="Taille estimée (employés)"><input name="sizeEstimate" type="number" min="0" className={inputClass} /></Field>
            <Field label="Source">
              <select name="source" defaultValue="TERRAIN" className={inputClass}>
                {PROSPECT_SOURCES.map((s) => <option key={s} value={s}>{SOURCE_LABEL[s]}</option>)}
              </select>
            </Field>
            <Field label="Formule visée"><input name="planWanted" className={inputClass} /></Field>
            <Field label="Valeur mensuelle estimée (FCFA)"><input name="monthlyValue" type="number" min="0" className={inputClass} /></Field>
            <Field label="Nom du contact"><input name="contactName" className={inputClass} /></Field>
            <Field label="Téléphone du contact"><input name="contactPhone" className={inputClass} /></Field>
            <Field label="E-mail du contact"><input name="contactEmail" type="email" className={inputClass} /></Field>
            <Field label="Prochaine action"><input name="nextAction" className={inputClass} /></Field>
            <Field label="Date de la prochaine action"><input name="nextActionAt" type="date" className={inputClass} /></Field>
          </div>
        </ConsoleForm>
      </section>

      <section className="space-y-3">
        {prospects.map((p) => (
          <article key={p.id} className="space-y-3 rounded-2xl border border-border bg-surface p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold">{p.companyName} <span className="text-xs text-muted">{p.sector ?? ""} {p.city ? `· ${p.city}` : ""}</span></p>
              <p className="text-xs text-muted">{STAGE_LABEL[p.stage]} · {SOURCE_LABEL[p.source]}{p.nextActionAt ? ` · action le ${p.nextActionAt.toLocaleDateString("fr-FR")}` : ""}</p>
            </div>
            <p className="text-xs text-muted">{safe(p.contactName) ?? "Contact non renseigné"} {p.monthlyValue ? `· ${p.monthlyValue.toLocaleString("fr-FR")} FCFA / mois` : ""}</p>
            {p.nextAction && <p className="text-xs">Prochaine action : {p.nextAction}</p>}
            {p.lostReason && <p className="text-xs text-red-700">Perdu : {p.lostReason}</p>}

            <ConsoleForm action={updateProspectAction} submitLabel="Mettre à jour" hidden={{ id: p.id }}>
              <div className="grid gap-3 md:grid-cols-4">
                <Field label="Étape">
                  <select name="stage" defaultValue={p.stage} className={inputClass}>
                    {PROSPECT_STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
                  </select>
                </Field>
                <Field label="Prochaine action"><input name="nextAction" defaultValue={p.nextAction ?? ""} className={inputClass} /></Field>
                <Field label="Date"><input name="nextActionAt" type="date" defaultValue={p.nextActionAt ? p.nextActionAt.toISOString().slice(0, 10) : ""} className={inputClass} /></Field>
                <Field label="Motif si perdu"><input name="lostReason" defaultValue={p.lostReason ?? ""} className={inputClass} /></Field>
              </div>
            </ConsoleForm>

            {p.stage === "GAGNE" && !p.companyId && (
              <ConsoleForm action={convertProspectAction} submitLabel="Créer l'entreprise et envoyer l'invitation" hidden={{ id: p.id }} />
            )}
            {p.companyId && <p className="text-xs text-green-700">Converti en client.</p>}
          </article>
        ))}
        {prospects.length === 0 && <p className="text-sm text-muted">Aucun prospect pour le moment.</p>}
      </section>
    </div>
  );
}
