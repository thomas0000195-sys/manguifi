import { prisma } from "@/lib/prisma";
import { loadBusinessIndicators } from "./indicatorsData";
import { monthlyEquivalent, profitLoss, cashForecast, unitEconomics, forecastMrr, monthKey, type FrequencyValue, type MonthRow } from "./finance";
import { getConsoleSettings } from "./settings";

const DAY = 24 * 60 * 60 * 1000;
const REAL_ORG = { isDemo: false, deletedAt: null, users: { none: { role: "SUPER_ADMIN" as const } } };
const INFRA = ["HEBERGEMENT", "BASE_DE_DONNEES", "EMAIL", "MESSAGERIE", "PAIEMENT"];

export async function loadFinance(now: Date = new Date()) {
  const settings = await getConsoleSettings();
  const start12 = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
  const expenses = await prisma.platformExpense.findMany({ select: { category: true, amountFcfa: true, frequency: true, startDate: true, endDate: true } });
  const payments = await prisma.payment.findMany({ where: { paidAt: { gte: start12 } }, select: { amount: true, paidAt: true } });
  const biz = await loadBusinessIndicators(now);

  // Mois glissants (12 derniers mois, du plus ancien au plus récent).
  const months: { key: string; start: Date; end: Date }[] = [];
  for (let i = 11; i >= 0; i--) {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
    months.push({ key: monthKey(start), start, end });
  }

  const expenseIn = (m: { start: Date; end: Date }, filter: (c: string) => boolean = () => true) =>
    expenses.reduce((sum, e) => {
      if (!filter(e.category)) return sum;
      if (e.startDate >= m.end) return sum;
      if (e.endDate && e.endDate < m.start) return sum;
      if (e.frequency === "PONCTUELLE") return e.startDate >= m.start && e.startDate < m.end ? sum + e.amountFcfa : sum;
      return sum + monthlyEquivalent(e.amountFcfa, e.frequency as FrequencyValue);
    }, 0);

  const rows: MonthRow[] = months.map((m) => ({
    month: m.key,
    revenue: payments.filter((p) => p.paidAt >= m.start && p.paidAt < m.end).reduce((s, p) => s + p.amount, 0),
    expenses: expenseIn(m),
  }));
  const pl = profitLoss(rows);

  const plannedMonthly = expenses.filter((e) => !e.endDate).reduce((s, e) => s + monthlyEquivalent(e.amountFcfa, e.frequency as FrequencyValue), 0);
  const cash = cashForecast(6, biz.mrr, plannedMonthly);

  // Croissance observée : instantané d'il y a 30 jours, sinon pas de base.
  const snapshot = await prisma.metricSnapshot.findFirst({ where: { day: { lte: new Date(now.getTime() - 30 * DAY) } }, orderBy: { day: "desc" } });
  const observedGrowthPct = snapshot && snapshot.mrr > 0 ? ((biz.mrr - snapshot.mrr) / snapshot.mrr) * 100 : 0;
  const scenarios = (["prudent", "realiste", "ambitieux"] as const).map((s) => ({ scenario: s, ...forecastMrr(biz.mrr, observedGrowthPct, biz.churnRate, s) }));

  // Marge brute : revenus des 30 derniers jours moins coûts d'infrastructure du même mois.
  const since30 = new Date(now.getTime() - 30 * DAY);
  const revenue30 = payments.filter((p) => p.paidAt >= since30).reduce((s, p) => s + p.amount, 0);
  const infraMonthly = expenses.filter((e) => !e.endDate && INFRA.includes(e.category)).reduce((s, e) => s + monthlyEquivalent(e.amountFcfa, e.frequency as FrequencyValue), 0);
  const grossMarginPct = revenue30 > 0 ? ((revenue30 - infraMonthly) / revenue30) * 100 : 0;
  const marketingMonthly = expenses.filter((e) => !e.endDate && e.category === "MARKETING").reduce((s, e) => s + monthlyEquivalent(e.amountFcfa, e.frequency as FrequencyValue), 0);
  const newPaying = await prisma.subscription.count({ where: { status: "ACTIF", createdAt: { gte: since30 }, org: REAL_ORG } });
  const unit = unitEconomics({ mrr: biz.mrr, payingClients: biz.activePaying, churnRate: biz.churnRate, marketingExpenses: marketingMonthly, newPayingClients: newPaying, grossMarginPct });

  // Marge par client : coût mensuel total réparti au prorata des pointages des 30 derniers jours.
  const totalMonthlyCost = expenses.filter((e) => !e.endDate).reduce((s, e) => s + monthlyEquivalent(e.amountFcfa, e.frequency as FrequencyValue), 0);
  const punchesByOrg = await prisma.attendance.groupBy({ by: ["orgId"], where: { timestamp: { gte: since30 }, org: REAL_ORG }, _count: { _all: true } });
  const totalPunches = punchesByOrg.reduce((s, p) => s + p._count._all, 0);
  const orgs = await prisma.organization.findMany({ where: REAL_ORG, select: { id: true, name: true, subscription: { select: { plan: true, status: true, priceApplied: true, billingCycle: true } } } });
  const clients = orgs.map((o) => {
    const punches = punchesByOrg.find((p) => p.orgId === o.id)?._count._all ?? 0;
    const cost = totalPunches > 0 ? Math.round((totalMonthlyCost * punches) / totalPunches) : 0;
    const revenue = o.subscription && o.subscription.status === "ACTIF" ? monthlyEquivalent(o.subscription.priceApplied, o.subscription.billingCycle === "ANNUEL" ? "ANNUELLE" : "MENSUELLE") : 0;
    return { id: o.id, name: o.name, plan: o.subscription?.plan ?? null, revenue, cost, margin: revenue - cost };
  }).sort((a, b) => a.margin - b.margin);

  return {
    pl, cash, scenarios, unit, grossMarginPct: Math.round(grossMarginPct * 10) / 10,
    observedGrowthPct: Math.round(observedGrowthPct * 10) / 10, hasGrowthHistory: !!snapshot,
    plannedMonthly, clients, fx: settings.fx, tax: settings.tax,
  };
}
