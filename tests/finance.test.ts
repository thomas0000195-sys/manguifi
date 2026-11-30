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
