/**
 * Droits des membres de la console : propriétaire, support, finance.
 * Lancer avec : npm run test:auth
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { canUseArea } from "../src/lib/console/permissions";

test("propriétaire : tous les domaines", () => {
  for (const area of ["any", "billing", "support", "owner"] as const) {
    assert.equal(canUseArea(null, area), true, area);
  }
});

test("support : utilisateurs, tickets, erreurs, lecture ouverte ; pas de facturation ni d'actions propriétaire", () => {
  assert.equal(canUseArea("SUPPORT", "any"), true);
  assert.equal(canUseArea("SUPPORT", "support"), true);
  assert.equal(canUseArea("SUPPORT", "billing"), false);
  assert.equal(canUseArea("SUPPORT", "owner"), false);
});

test("finance : abonnements, paiements, factures ; pas d'utilisateurs ni d'actions propriétaire", () => {
  assert.equal(canUseArea("FINANCE", "any"), true);
  assert.equal(canUseArea("FINANCE", "billing"), true);
  assert.equal(canUseArea("FINANCE", "support"), false);
  assert.equal(canUseArea("FINANCE", "owner"), false);
});
