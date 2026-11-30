/**
 * Calculs financiers de la plateforme. Lancer avec : npm run test:auth
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { toFcfa, monthlyEquivalent, isDueSoon, nextDue, monthKey, projectMonthEnd, DEFAULT_FX } from "../src/lib/console/finance";

test("conversion : EUR à 655,957 FCFA, FCFA inchangé", () => {
  assert.equal(toFcfa(10, "EUR"), 6560);
  assert.equal(toFcfa(5000, "XOF"), 5000);
  assert.equal(DEFAULT_FX.EUR, 655.957);
});

test("rythme mensuel : mensuelle telle quelle, annuelle divisée par 12, ponctuelle exclue", () => {
  assert.equal(monthlyEquivalent(12000, "MENSUELLE"), 12000);
  assert.equal(monthlyEquivalent(120000, "ANNUELLE"), 10000);
  assert.equal(monthlyEquivalent(50000, "PONCTUELLE"), 0);
});

test("alerte : échéance dans les 7 jours seulement", () => {
  const now = new Date("2026-12-01T00:00:00Z");
  assert.equal(isDueSoon(new Date("2026-12-05T00:00:00Z"), now), true);
  assert.equal(isDueSoon(new Date("2026-12-20T00:00:00Z"), now), false);
  assert.equal(isDueSoon(new Date("2026-11-30T00:00:00Z"), now), false);
  assert.equal(isDueSoon(null, now), false);
});

test("prochaine échéance : +1 mois ou +1 an, aucune pour une charge ponctuelle", () => {
  assert.equal(nextDue(new Date("2026-01-15T00:00:00Z"), "MENSUELLE")?.toISOString(), "2026-02-15T00:00:00.000Z");
  assert.equal(nextDue(new Date("2026-01-15T00:00:00Z"), "ANNUELLE")?.toISOString(), "2027-01-15T00:00:00.000Z");
  assert.equal(nextDue(new Date("2026-01-15T00:00:00Z"), "PONCTUELLE"), null);
});

test("objectif : clé de mois et projection de fin de mois au rythme actuel", () => {
  assert.equal(monthKey(new Date("2026-03-09T00:00:00Z")), "2026-03");
  assert.equal(projectMonthEnd(150000, 15, 30), 300000);
  assert.equal(projectMonthEnd(0, 0, 30), 0);
});

// --- Rentabilité (lot 4, partie 4) ---
import { profitLoss, cashForecast, unitEconomics, forecastMrr } from "../src/lib/console/finance";

test("compte de résultat : résultat et marge par mois, totaux", () => {
  const r = profitLoss([{ month: "2026-01", revenue: 100000, expenses: 40000 }, { month: "2026-02", revenue: 0, expenses: 5000 }]);
  assert.equal(r.rows[0].result, 60000);
  assert.equal(r.rows[0].marginPct, 60);
  assert.equal(r.rows[1].marginPct, null);
  assert.equal(r.totals.result, 55000);
});

test("trésorerie prévisionnelle : solde cumulé sur les mois", () => {
  const f = cashForecast(3, 100000, 40000, 50000);
  assert.deepEqual(f.map((x) => x.balance), [110000, 170000, 230000]);
});

test("économie unitaire : ARPA, LTV, CAC, ratio, délai de rentabilisation", () => {
  const e = unitEconomics({ mrr: 300000, payingClients: 10, churnRate: 0.05, marketingExpenses: 100000, newPayingClients: 5, grossMarginPct: 80 });
  assert.equal(e.arpa, 30000);
  assert.equal(e.ltv, Math.round((30000 * 0.8) / 0.05));
  assert.equal(e.cac, 20000);
  assert.equal(e.ltvCacRatio, Math.round(((30000 * 0.8) / 0.05 / 20000) * 10) / 10);
  assert.equal(e.paybackMonths, Math.round((20000 / (30000 * 0.8)) * 10) / 10);
});

test("économie unitaire : sans base, pas de ratio inventé", () => {
  const e = unitEconomics({ mrr: 0, payingClients: 0, churnRate: 0, marketingExpenses: 0, newPayingClients: 0, grossMarginPct: 80 });
  assert.equal(e.arpa, null);
  assert.equal(e.ltv, null);
  assert.equal(e.cac, null);
  assert.equal(e.ltvCacRatio, null);
});

test("prévision MRR : trois scénarios, prudent sous réaliste sous ambitieux", () => {
  const p = forecastMrr(100000, 10, 0.05, "prudent");
  const r = forecastMrr(100000, 10, 0.05, "realiste");
  const a = forecastMrr(100000, 10, 0.05, "ambitieux");
  assert.ok(p.m12 < r.m12 && r.m12 < a.m12);
  assert.equal(r.m3, Math.round(100000 * Math.pow(1.05, 3)));
});

test("cycle d'abonnement : un client annuel compte son prix ÷ 12 par mois", () => {
  // Régression : le cycle ANNUEL ne doit pas être passé comme une charge ponctuelle (valeur 0).
  assert.equal(monthlyEquivalent(550000, "ANNUELLE"), Math.round(550000 / 12));
  assert.equal(monthlyEquivalent(550000, "MENSUELLE"), 550000);
});
