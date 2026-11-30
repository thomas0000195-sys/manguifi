"use server";

import { prisma } from "@/lib/prisma";
import { requireConsoleUser } from "@/lib/console/guard";
import { logConsoleAudit } from "@/lib/console/consoleAudit";
import {
  EXPENSE_CATEGORIES, SUGGESTED_EXPENSES, toFcfa, nextDue,
  type ExpenseCategoryValue, type CurrencyValue, type FrequencyValue,
} from "@/lib/console/finance";
import { revalidatePath } from "next/cache";

export type FinanceState = { error?: string; success?: boolean; message?: string };

const CURRENCIES: CurrencyValue[] = ["XOF", "EUR", "USD"];
const FREQUENCIES: FrequencyValue[] = ["MENSUELLE", "ANNUELLE", "PONCTUELLE"];
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Ajoute une charge. Le montant FCFA est calculé à partir de la devise d'origine. */
export async function createExpenseAction(_prev: FinanceState, formData: FormData): Promise<FinanceState> {
  const actor = await requireConsoleUser("owner");
  const label = text(formData, "label");
  const category = text(formData, "category") as ExpenseCategoryValue;
  const currency = (text(formData, "currency") || "XOF") as CurrencyValue;
  const frequency = text(formData, "frequency") as FrequencyValue;
  const amountOrigin = Number(text(formData, "amount"));
  const startRaw = text(formData, "startDate");
  const start = startRaw ? new Date(startRaw) : new Date();

  if (label.length < 2) return { error: "Libellé requis." };
  if (!(EXPENSE_CATEGORIES as readonly string[]).includes(category)) return { error: "Catégorie invalide." };
  if (!CURRENCIES.includes(currency)) return { error: "Devise invalide." };
  if (!FREQUENCIES.includes(frequency)) return { error: "Fréquence invalide." };
  if (!Number.isFinite(amountOrigin) || amountOrigin < 0) return { error: "Montant invalide." };
  if (Number.isNaN(start.getTime())) return { error: "Date de début invalide." };

  const expense = await prisma.platformExpense.create({
    data: {
      label, category, frequency, currencyOrigin: currency,
      amountOrigin: Math.round(amountOrigin),
      amountFcfa: toFcfa(amountOrigin, currency),
      startDate: start,
      nextDueDate: nextDue(start, frequency),
      notes: text(formData, "notes") || null,
    },
  });
  await logConsoleAudit({ actorId: actor.id, orgId: actor.orgId, action: "console.expense_created", entityType: "PlatformExpense", entityId: expense.id, after: { label, category, amountFcfa: expense.amountFcfa, frequency } });
  revalidatePath("/console/finances");
  return { success: true };
}

/** Termine une charge (elle n'est plus comptée à partir de la date). La ligne est conservée. */
export async function endExpenseAction(_prev: FinanceState, formData: FormData): Promise<FinanceState> {
  const actor = await requireConsoleUser("owner");
  const id = text(formData, "id");
  const current = await prisma.platformExpense.findUnique({ where: { id }, select: { endDate: true, label: true } });
  if (!current) return { error: "Charge introuvable." };
  if (current.endDate) return { error: "Cette charge est déjà terminée." };
  await prisma.platformExpense.update({ where: { id }, data: { endDate: new Date(), nextDueDate: null } });
  await logConsoleAudit({ actorId: actor.id, orgId: actor.orgId, action: "console.expense_ended", entityType: "PlatformExpense", entityId: id, before: { endDate: null } });
  revalidatePath("/console/finances");
  return { success: true };
}

/** Crée les postes suggérés à 0 FCFA, sans doublon de libellé. À compléter ensuite. */
export async function addSuggestedExpensesAction(): Promise<FinanceState> {
  const actor = await requireConsoleUser("owner");
  const existing = new Set((await prisma.platformExpense.findMany({ select: { label: true } })).map((e) => e.label));
  const now = new Date();
  let created = 0;
  for (const s of SUGGESTED_EXPENSES) {
    if (existing.has(s.label)) continue;
    await prisma.platformExpense.create({
      data: { label: s.label, category: s.category, frequency: s.frequency, currencyOrigin: s.currency, amountOrigin: 0, amountFcfa: 0, startDate: now, nextDueDate: nextDue(now, s.frequency), notes: "À compléter" },
    });
    created++;
  }
  await logConsoleAudit({ actorId: actor.id, orgId: actor.orgId, action: "console.expense_suggested_added", entityType: "PlatformExpense", entityId: "suggested", after: { created } });
  revalidatePath("/console/finances");
  return { success: true, message: `${created} poste(s) ajouté(s).` };
}

/** Objectif mensuel : un indicateur, une valeur cible, un mois (AAAA-MM). */
export async function setFounderGoalAction(_prev: FinanceState, formData: FormData): Promise<FinanceState> {
  const actor = await requireConsoleUser("owner");
  const indicator = text(formData, "indicator");
  const month = text(formData, "month");
  const target = Number(text(formData, "target"));
  if (!["mrr", "payants", "encaisse"].includes(indicator)) return { error: "Indicateur inconnu." };
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return { error: "Mois au format AAAA-MM." };
  if (!Number.isInteger(target) || target < 0) return { error: "Cible invalide." };
  await prisma.founderGoal.upsert({
    where: { indicator_month: { indicator, month } },
    create: { indicator, month, target },
    update: { target },
  });
  await logConsoleAudit({ actorId: actor.id, orgId: actor.orgId, action: "console.goal_set", entityType: "FounderGoal", entityId: `${indicator}:${month}`, after: { target } });
  revalidatePath("/console/finances");
  return { success: true };
}
