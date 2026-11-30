import Link from "next/link";
import { createCompanyAction } from "@/app/actions/console-company";
import ConsoleForm from "../ConsoleForm";
import { Field, inputClass } from "../formParts";
import { PLAN_CODES, PLANS } from "@/lib/console/pricing";

export default function NewCompanyPage() {
  const plans = PLAN_CODES.filter((c) => c !== "ENTREPRISE");
  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <Link href="/console/entreprises" className="text-sm text-muted underline">← Entreprises</Link>
        <h1 className="mt-2 text-xl font-bold">Nouvelle entreprise</h1>
        <p className="mt-1 text-sm text-muted">
          Un essai de 30 jours démarre à la création. L&apos;administrateur reçoit un e-mail pour créer son mot de passe.
        </p>
      </div>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-3 font-semibold">Entreprise</h2>
        <ConsoleForm action={createCompanyAction} submitLabel="Créer et inviter l'administrateur">
          <Field label="Nom de l'entreprise *"><input name="orgName" required className={inputClass} /></Field>
          <Field label="Raison sociale"><input name="legalName" className={inputClass} /></Field>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="NINEA"><input name="ninea" className={inputClass} /></Field>
            <Field label="RCCM"><input name="rccm" className={inputClass} /></Field>
          </div>
          <Field label="Adresse"><input name="address" className={inputClass} /></Field>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Téléphone"><input name="contactPhone" className={inputClass} /></Field>
            <Field label="E-mail de contact"><input name="contactEmail" type="email" className={inputClass} /></Field>
          </div>
          <Field label="Secteur"><input name="sector" className={inputClass} /></Field>

          <h2 className="pt-2 font-semibold">Administrateur</h2>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Nom *"><input name="adminName" required className={inputClass} /></Field>
            <Field label="E-mail *"><input name="adminEmail" type="email" required className={inputClass} /></Field>
          </div>

          <h2 className="pt-2 font-semibold">Formule après l&apos;essai</h2>
          <Field label="Formule">
            <select name="plan" defaultValue="BASIC" className={inputClass}>
              {plans.map((code) => (
                <option key={code} value={code}>{PLANS[code].label} — {PLANS[code].monthlyPrice?.toLocaleString("fr-FR")} FCFA / mois</option>
              ))}
            </select>
          </Field>
        </ConsoleForm>
      </section>
    </div>
  );
}
