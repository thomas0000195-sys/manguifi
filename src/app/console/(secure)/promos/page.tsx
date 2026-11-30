import { prisma } from "@/lib/prisma";
import { PLAN_CODES } from "@/lib/console/pricing";
import { createPromoAction, setPromoActiveAction } from "@/app/actions/console-promo";
import ConsoleForm from "../entreprises/ConsoleForm";
import { Field, inputClass } from "../entreprises/formParts";

export default async function PromosPage() {
  const promos = await prisma.promoCode.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
  const formulas = PLAN_CODES.filter((c) => c !== "ENTREPRISE");

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-xl font-bold">Codes promo</h1>
      <p className="text-sm text-muted">
        Remise en pourcentage (maximum 50 %) ou en FCFA. Un seul code par abonnement, sans cumul avec l&apos;offre fondateurs.
        Changer la formule retire le code.
      </p>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-3 font-semibold">Nouveau code</h2>
        <ConsoleForm action={createPromoAction} submitLabel="Créer le code">
          <div className="grid gap-3 md:grid-cols-3">
            <Field label="Code *"><input name="code" required className={inputClass} placeholder="RENTREE25" /></Field>
            <Field label="Type *">
              <select name="kind" defaultValue="PERCENT" className={inputClass}>
                <option value="PERCENT">Pourcentage</option>
                <option value="FIXED">Montant (FCFA)</option>
              </select>
            </Field>
            <Field label="Valeur *"><input name="value" type="number" min="1" required className={inputClass} /></Field>
            <Field label="Durée (mois, 1 à 12)"><input name="durationMonths" type="number" min="1" max="12" defaultValue="1" className={inputClass} /></Field>
            <Field label="Valide jusqu'au"><input name="validUntil" type="date" className={inputClass} /></Field>
            <Field label="Utilisations max"><input name="maxUses" type="number" min="1" className={inputClass} /></Field>
          </div>
          <fieldset className="text-sm">
            <legend className="text-muted">Formules concernées (aucune cochée = toutes)</legend>
            <div className="mt-1 flex flex-wrap gap-3">
              {formulas.map((f) => (
                <label key={f} className="flex items-center gap-1">
                  <input type="checkbox" name="plans" value={f} /> {f}
                </label>
              ))}
            </div>
          </fieldset>
        </ConsoleForm>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-3 font-semibold">Codes existants</h2>
        <ul className="divide-y divide-border text-sm">
          {promos.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="font-mono font-semibold">{p.code}</p>
                <p className="text-xs text-muted">
                  {p.kind === "PERCENT" ? `−${p.value} %` : `−${p.value.toLocaleString("fr-FR")} FCFA`} · {p.durationMonths} mois
                  {" · "}utilisé {p.usesCount}{p.maxUses !== null ? ` / ${p.maxUses}` : ""}
                  {p.validUntil ? ` · valide jusqu'au ${p.validUntil.toLocaleDateString("fr-FR")}` : ""}
                  {p.plans.length > 0 ? ` · ${p.plans.join(", ")}` : ""}
                  {" · "}{p.active ? "actif" : "désactivé"}
                </p>
              </div>
              <ConsoleForm
                action={setPromoActiveAction}
                submitLabel={p.active ? "Désactiver" : "Réactiver"}
                hidden={{ id: p.id, active: p.active ? "false" : "true" }}
                danger={p.active}
              />
            </li>
          ))}
          {promos.length === 0 && <li className="py-3 text-muted">Aucun code.</li>}
        </ul>
      </section>
    </div>
  );
}
