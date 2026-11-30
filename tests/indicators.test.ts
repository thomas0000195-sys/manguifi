/**
 * Indicateurs business (fonctions pures) et lien de relance WhatsApp.
 * Lancer avec : npm run test:auth
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  monthlyEquivalent,
  computeMrr,
  computeArr,
  mrrByPlan,
  pendingMonthly,
  trialConversionRate,
  monthlyChurnRate,
  firstBlockedStep,
  funnelCounts,
  whatsappRelanceLink,
  type SubscriptionFact,
} from "../src/lib/console/indicators";

const basic: SubscriptionFact = { plan: "BASIC", billingCycle: "MENSUEL", priceApplied: 21000, status: "ACTIF" };
const annualEquipe: SubscriptionFact = { plan: "EQUIPE", billingCycle: "ANNUEL", priceApplied: 550000, status: "ACTIF" };
const trial: SubscriptionFact = { plan: "PREMIUM", billingCycle: "MENSUEL", priceApplied: 150000, status: "ESSAI" };
const unpaid: SubscriptionFact = { plan: "ESSENTIEL", billingCycle: "MENSUEL", priceApplied: 100000, status: "IMPAYE" };

test("annuel : mensuel équivalent = prix / 12", () => {
  assert.equal(monthlyEquivalent(annualEquipe), Math.round(550000 / 12));
});

test("MRR : seuls les abonnements actifs comptent, annuels ramenés au mois", () => {
  const mrr = computeMrr([basic, annualEquipe, trial, unpaid]);
  assert.equal(mrr, 21000 + Math.round(550000 / 12));
});

test("ARR : MRR × 12", () => {
  assert.equal(computeArr([basic]), 21000 * 12);
});

test("MRR par formule : toutes les formules sont présentes, dans l'ordre", () => {
  const rows = mrrByPlan([basic, annualEquipe]);
  assert.deepEqual(rows.map((r) => r.plan), ["BASIC", "EQUIPE", "ESSENTIEL", "PREMIUM", "ENTREPRISE"]);
  assert.equal(rows[0].mrr, 21000);
  assert.equal(rows[0].companies, 1);
});

test("en attente : abonnements impayés, mensuel équivalent", () => {
  assert.equal(pendingMonthly([basic, unpaid, trial]), 100000);
});

test("conversion : payants parmi les essais terminés, 0 si aucun essai terminé", () => {
  assert.equal(trialConversionRate([]), 0);
  const rate = trialConversionRate([
    { hasPayment: true, status: "ACTIF" },
    { hasPayment: false, status: "EXPIRE" },
    { hasPayment: false, status: "ESSAI" },
  ]);
  assert.equal(rate, 0.5);
});

test("désabonnement : résiliations sur 30 jours rapportées à la base", () => {
  assert.equal(monthlyChurnRate({ activePaying: 9, terminatedLast30Days: 1 }), 0.1);
  assert.equal(monthlyChurnRate({ activePaying: 0, terminatedLast30Days: 0 }), 0);
});

test("entonnoir : première étape non franchie", () => {
  assert.equal(firstBlockedStep({ invitation: true, site: true, employee: false, punch: false }), "employee");
  assert.equal(firstBlockedStep({ invitation: true, site: true, employee: true, punch: true }), null);
});

test("entonnoir : compteurs par étape", () => {
  const counts = funnelCounts([
    { invitation: true, site: true, employee: true, punch: true },
    { invitation: true, site: false, employee: false, punch: false },
  ]);
  assert.deepEqual(counts, { invitation: 2, site: 1, employee: 1, punch: 1 });
});

test("relance WhatsApp : numéro local à 9 chiffres reçoit l'indicatif 221", () => {
  const link = whatsappRelanceLink("77 123 45 67", "Bonjour");
  assert.equal(link, "https://wa.me/221771234567?text=Bonjour");
});

test("relance WhatsApp : numéro avec indicatif, sans chiffres parasites", () => {
  assert.equal(whatsappRelanceLink("+221 77 123 45 67", "Hi")?.startsWith("https://wa.me/221771234567"), true);
});

test("relance WhatsApp : pas de numéro, pas de lien", () => {
  assert.equal(whatsappRelanceLink(null, "x"), null);
  assert.equal(whatsappRelanceLink("12", "x"), null);
});

// --- Cockpit (lot 4) ---
import { computeHealthScore, componentScores, changePct, goalProgress, quarterOfDay } from "../src/lib/console/cockpit";

test("score de santé : composantes neutres à 50, incidents à 100, score moyen 55", () => {
  const r = computeHealthScore({ mrrGrowthPct: null, retentionPct: null, collectionPct: null, activationPct: null, criticalIncidents: 0 });
  assert.equal(componentScores({ mrrGrowthPct: null, retentionPct: null, collectionPct: null, activationPct: null, criticalIncidents: 0 }).growth, 50);
  assert.equal(r.score, 55);
});

test("score de santé : bornes et incidents critiques", () => {
  const best = computeHealthScore({ mrrGrowthPct: 50, retentionPct: 100, collectionPct: 100, activationPct: 100, criticalIncidents: 0 });
  assert.equal(best.score, 100);
  const worst = computeHealthScore({ mrrGrowthPct: -50, retentionPct: 0, collectionPct: 0, activationPct: 0, criticalIncidents: 10 });
  assert.equal(worst.score, 0);
  assert.equal(componentScores({ mrrGrowthPct: 0, retentionPct: 0, collectionPct: 0, activationPct: 0, criticalIncidents: 3 }).incidents, 40);
});

test("évolution : pourcentage, absent si pas de référence", () => {
  assert.equal(changePct(120, 100), 20);
  assert.equal(changePct(80, 100), -20);
  assert.equal(changePct(10, null), null);
  assert.equal(changePct(10, 0), null);
});

test("objectif : pourcentage atteint et projection de fin de mois", () => {
  const g = goalProgress(150000, 300000, 15, 30);
  assert.equal(g.percent, 50);
  assert.equal(g.projected, 300000);
  assert.equal(g.onTrack, true);
  assert.equal(goalProgress(100000, 300000, 15, 30).onTrack, false);
});

test("tranche de 15 minutes", () => {
  assert.equal(quarterOfDay(new Date("2026-12-01T00:00:00Z")), 0);
  assert.equal(quarterOfDay(new Date("2026-12-01T09:31:00Z")), 38);
  assert.equal(quarterOfDay(new Date("2026-12-01T23:59:00Z")), 95);
});

// --- Santé client (lot 5) ---
import { computeClientHealth, clientStatus, regularityPct } from "../src/lib/console/clientHealth";

test("santé client : entreprise saine = vert", () => {
  const r = computeClientHealth({ coverage: 100, regularity: 100, daysSinceAdminLogin: 1, payment: "ok", incidents30: 0, ageDays: 200 });
  assert.equal(r.score, 100);
  assert.equal(r.status, "vert");
});

test("santé client : entreprise à l'abandon = rouge", () => {
  const r = computeClientHealth({ coverage: 0, regularity: 0, daysSinceAdminLogin: 60, payment: "retard", incidents30: 5, ageDays: 200 });
  assert.equal(r.status, "rouge");
  assert.ok(r.score < 40);
});

test("santé client : statuts aux seuils 70 et 40", () => {
  assert.equal(clientStatus(70), "vert");
  assert.equal(clientStatus(69), "orange");
  assert.equal(clientStatus(40), "orange");
  assert.equal(clientStatus(39), "rouge");
});

test("régularité : dernière semaine comparée à la moyenne, sans base = neutre", () => {
  assert.equal(regularityPct(50, [100, 100, 100, 100]), 50);
  assert.equal(regularityPct(200, [100]), 100);
  assert.equal(regularityPct(10, []), null);
  assert.equal(regularityPct(10, [0, 0]), null);
});

// --- Alertes de départ (lot 5) ---
import { riskAlerts } from "../src/lib/console/clientHealth";

test("alertes de départ : aucune pour une entreprise saine", () => {
  assert.deepEqual(riskAlerts({ punchesRecent: 100, punchesPrevious: 100, daysSinceAdminLogin: 2, paymentLateDays: 0, oldestOpenTicketDays: null, ageDays: 200 }), []);
});

test("alertes de départ : chaque seuil déclenche sa propre alerte", () => {
  const base = { punchesRecent: 100, punchesPrevious: 100, daysSinceAdminLogin: 2, paymentLateDays: 0, oldestOpenTicketDays: null, ageDays: 200 };
  assert.deepEqual(riskAlerts({ ...base, punchesRecent: 60 }), ["baisse_pointages"]);
  assert.deepEqual(riskAlerts({ ...base, daysSinceAdminLogin: 20 }), ["pas_de_connexion_admin"]);
  assert.deepEqual(riskAlerts({ ...base, paymentLateDays: 8 }), ["paiement_en_retard"]);
  assert.deepEqual(riskAlerts({ ...base, oldestOpenTicketDays: 6 }), ["ticket_non_resolu"]);
});

test("alertes de départ : seuils exacts, entreprise très jeune épargnée", () => {
  const base = { punchesRecent: 70, punchesPrevious: 100, daysSinceAdminLogin: 14, paymentLateDays: 7, oldestOpenTicketDays: 5, ageDays: 200 };
  assert.deepEqual(riskAlerts(base), []);
  assert.deepEqual(riskAlerts({ ...base, daysSinceAdminLogin: null, ageDays: 5 }), []);
});

// --- Cohortes et segments (lot 5) ---
import { retentionByCohort, ghostRatio, upgradePotential, sectorSummary, addMonths } from "../src/lib/console/segments";

test("cohortes : rétention M+k, pas de valeur sans recul ni taille suffisante", () => {
  const mk = (id: number, created: string, months: string[]) => ({ id: String(id), createdAt: new Date(created), activeMonths: months });
  const companies = [0, 1, 2, 3, 4].map((i) => mk(i, "2026-01-10T00:00:00Z", i < 4 ? ["2026-01", "2026-02", "2026-04"] : ["2026-01"]));
  const rows = retentionByCohort(companies, "2026-06");
  assert.equal(rows[0].cohort, "2026-01");
  assert.equal(rows[0].values[0], 80);
  assert.equal(rows[0].values[1], 80);
  assert.equal(rows[0].values[3], null);
  const small = retentionByCohort(companies.slice(0, 2), "2026-06");
  assert.equal(small[0].values[0], null);
});

test("comptes fantômes : aucun ratio sous 5 employés", () => {
  assert.equal(ghostRatio(4, 0), null);
  assert.equal(ghostRatio(10, 6), 40);
});

test("montée en gamme : écart de prix avec la formule suivante, aucun en haut de grille", () => {
  assert.equal(upgradePotential(30000, 55000), 25000);
  assert.equal(upgradePotential(150000, null), null);
});

test("secteurs : conversion, MRR moyen, effectif moyen, secteur vide regroupé", () => {
  const s = sectorSummary([
    { sector: "Restaurant", paying: true, trialEnded: true, converted: true, mrr: 30000, employees: 6 },
    { sector: " restaurant ", paying: false, trialEnded: true, converted: false, mrr: 0, employees: 4 },
    { sector: null, paying: false, trialEnded: false, converted: false, mrr: 0, employees: 2 },
  ]);
  const resto = s.find((x) => x.sector === "restaurant");
  assert.equal(resto?.companies, 2);
  assert.equal(resto?.conversionPct, 50);
  assert.equal(resto?.avgMrr, 30000);
  assert.ok(s.some((x) => x.sector === "non renseigné"));
});

test("mois : ajout de mois au libellé AAAA-MM", () => {
  assert.equal(addMonths("2026-11", 3), "2027-02");
});

// --- Sécurité agrégée (lot 6) ---
import { fraudByCompany } from "../src/lib/console/security";

test("fraude : appareil partagé, positions identiques et séries détectés par entreprise", () => {
  const t = (s: number) => new Date(Date.UTC(2026, 11, 1, 9, 0, s));
  const rows = [
    { orgId: "a", employeeId: "e1", deviceFingerprint: "d1", latitude: 14.7, longitude: -17.4, timestamp: t(0) },
    { orgId: "a", employeeId: "e2", deviceFingerprint: "d1", latitude: 14.7, longitude: -17.4, timestamp: t(100) },
    { orgId: "a", employeeId: "e3", deviceFingerprint: "d2", latitude: 14.7, longitude: -17.4, timestamp: t(200) },
    { orgId: "a", employeeId: "e1", deviceFingerprint: "d3", latitude: 14.7, longitude: -17.4, timestamp: t(5) },
    { orgId: "b", employeeId: "x1", deviceFingerprint: "d9", latitude: null, longitude: null, timestamp: t(0) },
  ];
  const r = fraudByCompany(rows);
  const a = r.find((x) => x.orgId === "a");
  assert.equal(a?.sharedDevices, 1);
  assert.equal(a?.samePositionGroups, 1);
  assert.equal(a?.bursts, 1);
  assert.equal(r.find((x) => x.orgId === "b")?.level, "faible");
});

// --- Exploitation (lot 6.2) ---
import { quotaAlerts, versionLower } from "../src/lib/console/ops";

test("quotas : alerte à partir de 80 % de la limite seulement", () => {
  const base = { neon: { used: 0, limit: 0.5 }, resend: { used: 0, limit: 3000 }, whatsapp: { usedFcfa: 0, limitFcfa: 0 }, vercel: { usedPercent: 0 } };
  assert.deepEqual(quotaAlerts(base), []);
  assert.equal(quotaAlerts({ ...base, resend: { used: 2400, limit: 3000 } }).length, 1);
  assert.equal(quotaAlerts({ ...base, vercel: { usedPercent: 85 } }).length, 1);
});

test("version minimale : comparaison composante par composante", () => {
  assert.equal(versionLower("1.2.0", "1.10.0"), true);
  assert.equal(versionLower("2.0.0", "1.9.9"), false);
  assert.equal(versionLower("1.0", "1.0.0"), false);
});

// --- Baromètre (lot 6.4) ---
import { punctualityBarometer, mondayGap } from "../src/lib/console/barometer";

test("baromètre : aucun groupe publié avec moins de 5 entreprises", () => {
  const rows = [1, 2, 3].map((i) => ({ orgId: "o" + i, sector: "restaurant", weekday: 1, hour: 9, month: "2026-11", late: i === 1 }));
  const b = punctualityBarometer(rows);
  assert.equal(b.bySector[0].rate, null);
  assert.equal(b.total[0].companies, 3);
});

test("baromètre : taux de ponctualité et écart du lundi quand le groupe est publiable", () => {
  const rows = [1, 2, 3, 4, 5].flatMap((i) => [
    { orgId: "o" + i, sector: "ecole", weekday: 1, hour: 8, month: "2026-11", late: i <= 2 }, // lundi : 3/5 à l'heure
    { orgId: "o" + i, sector: "ecole", weekday: 2, hour: 8, month: "2026-11", late: false }, // mardi : 5/5
  ]);
  const b = punctualityBarometer(rows);
  assert.equal(b.byWeekday.find((r) => r.key === "lundi")?.rate, 60);
  assert.equal(b.total[0].rate, 80);
  assert.equal(mondayGap(b.byWeekday, b.total), -20);
});

// --- Retours clients (lot 7b) ---
import { npsScore } from "../src/lib/console/segments";

test("NPS : promoteurs moins détracteurs, sans réponse = null", () => {
  assert.equal(npsScore([]), null);
  assert.equal(npsScore([10, 9, 8, 6, 3]), 0);
  assert.equal(npsScore([10, 10, 9, 10]), 100);
});
