import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireConsoleUser } from "@/lib/console/guard";
import { EXPENSE_CATEGORIES, monthlyEquivalent, isDueSoon, monthKey } from "@/lib/console/finance";
import { createExpenseAction, endExpenseAction, addSuggestedExpensesAction, setFounderGoalAction } from "@/app/actions/console-finance";
import ConsoleForm from "../entreprises/ConsoleForm";
import { Field, inputClass } from "../entreprises/formParts";

const fcfa = (n: number) => `${n.toLocaleString("fr-FR").replace(/ | /g, " ")} FCFA`;
const fmt = (d: Date | null) => (d ? d.toLocaleDateString("fr-FR") : "—");

export default async function FinancesPage() {
  await requireConsoleUser("owner").catch(() => notFound());
  const now = new Date();
  const expenses = await prisma.platformExpense.findMany({ where: { endDate: null }, orderBy: { label: "asc" } });
  const monthlyTotal = expenses.reduce((sum, e) => sum + monthlyEquivalent(e.amountFcfa, e.frequency), 0);
  const dueSoon = expenses.filter((e) => isDueSoon(e.nextDueDate, now));
  const goals = await prisma.founderGoal.findMany({ where: { month: monthKey(now) } });

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-xl font-bold">Finances</h1>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <div className="rounded-2xl border border-border bg-surface p-4"><p className="text-xs text-muted">Charges mensuelles</p><p className="text-xl font-bold">{fcfa(monthlyTotal)}</p></div>
        <div className="rounded-2xl border border-border bg-surface p-4"><p className="text-xs text-muted">Postes actifs</p><p className="text-xl font-bold">{expenses.length}</p></div>
        <div className="rounded-2xl border border-border bg-surface p-4"><p className="text-xs text-muted">Échéances dans 7 jours</p><p className="text-xl font-bold">{dueSoon.length}</p></div>
      </section>

      {dueSoon.length > 0 && (
        <section className="rounded-2xl border border-orange-200 bg-orange-50 p-4 text-sm text-orange-800">
          À payer dans les 7 jours : {dueSoon.map((e) => `${e.label} (${fmt(e.nextDueDate)})`).join(", ")}
        </section>
      )}

      <section className="rounded-2xl border border-border bg-surface p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Charges</h2>
          <ConsoleForm action={addSuggestedExpensesAction} submitLabel="Ajouter les postes suggérés (à 0 FCFA)" />
        </div>
        <ul className="divide-y divide-border text-sm">
          {expenses.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div>
                <p className="font-medium">{e.label}</p>
                <p className="text-xs text-muted">
                  {e.category} · {e.frequency.toLowerCase()} · {fcfa(e.amountFcfa)}
                  {e.currencyOrigin !== "XOF" && e.amountOrigin ? ` (${e.amountOrigin} ${e.currencyOrigin})` : ""}
                  {e.nextDueDate ? ` · prochaine échéance ${fmt(e.nextDueDate)}` : ""}
                  {e.notes ? ` · ${e.notes}` : ""}
                </p>
              </div>
              <ConsoleForm action={endExpenseAction} submitLabel="Terminer" hidden={{ id: e.id }} danger />
            </li>
          ))}
          {expenses.length === 0 && <li className="py-2 text-muted">Aucune charge.</li>}
        </ul>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-3 font-semibold">Nouvelle charge</h2>
        <ConsoleForm action={createExpenseAction} submitLabel="Ajouter la charge">
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Libellé *"><input name="label" required className={inputClass} /></Field>
            <Field label="Catégorie *">
              <select name="category" className={inputClass}>
                {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Montant *"><input name="amount" type="number" min="0" step="any" required className={inputClass} /></Field>
            <Field label="Devise">
              <select name="currency" defaultValue="XOF" className={inputClass}>
                <option value="XOF">FCFA</option><option value="EUR">EUR</option><option value="USD">USD</option>
              </select>
            </Field>
            <Field label="Fréquence">
              <select name="frequency" defaultValue="MENSUELLE" className={inputClass}>
                <option value="MENSUELLE">Mensuelle</option><option value="ANNUELLE">Annuelle</option><option value="PONCTUELLE">Ponctuelle</option>
              </select>
            </Field>
            <Field label="Date de début"><input name="startDate" type="date" className={inputClass} /></Field>
          </div>
          <Field label="Notes"><input name="notes" className={inputClass} /></Field>
        </ConsoleForm>
      </section>

      <section className="rounded-2xl border border-border bg-surface p-4">
        <h2 className="mb-1 font-semibold">Objectifs du mois ({monthKey(now)})</h2>
        <p className="mb-3 text-xs text-muted">Indicateurs : mrr (FCFA), payants (nombre), encaisse (FCFA).</p>
        <ul className="mb-3 text-sm">
          {goals.map((g) => <li key={g.id}>{g.indicator} : objectif {g.target}</li>)}
          {goals.length === 0 && <li className="text-muted">Aucun objectif ce mois-ci.</li>}
        </ul>
        <ConsoleForm action={setFounderGoalAction} submitLabel="Enregistrer l'objectif">
          <div className="grid gap-3 md:grid-cols-3">
            <Field label="Indicateur">
              <select name="indicator" className={inputClass}>
                <option value="mrr">MRR</option><option value="payants">Clients payants</option><option value="encaisse">Encaissé</option>
              </select>
            </Field>
            <Field label="Mois (AAAA-MM)"><input name="month" defaultValue={monthKey(now)} className={inputClass} /></Field>
            <Field label="Cible"><input name="target" type="number" min="0" required className={inputClass} /></Field>
          </div>
        </ConsoleForm>
      </section>
    </div>
  );
}
