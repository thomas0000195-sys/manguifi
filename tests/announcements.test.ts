/**
 * Ciblage des bannières : analyse des identifiants d'entreprises saisis.
 * Lancer avec : npm run test:auth
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseOrgIds } from "../src/lib/announcements";

test("identifiants : séparés par des retours à la ligne ou des virgules", () => {
  assert.deepEqual(parseOrgIds("abc123\ndef456, ghi789"), ["abc123", "def456", "ghi789"]);
});

test("identifiants : vide donne une liste vide (toutes les entreprises)", () => {
  assert.deepEqual(parseOrgIds("   \n  "), []);
});
