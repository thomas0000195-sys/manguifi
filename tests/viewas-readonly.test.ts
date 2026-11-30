/**
 * « Voir en tant que » : le proxy refuse toute écriture tant que la session est
 * ouverte, et ne touche pas aux requêtes normales.
 * Lancer avec : npm run test:auth
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { proxy } from "../src/proxy";

function req(method: string, withViewAs: boolean) {
  const headers: Record<string, string> = {};
  if (withViewAs) headers.cookie = "manguifi_viewas=test-token";
  return new NextRequest("https://manguifi.test/dashboard", { method, headers });
}

test("voir en tant que : une écriture (POST) est refusée avec 403", () => {
  const res = proxy(req("POST", true));
  assert.equal(res.status, 403);
});

test("voir en tant que : DELETE et PATCH sont refusés", () => {
  assert.equal(proxy(req("DELETE", true)).status, 403);
  assert.equal(proxy(req("PATCH", true)).status, 403);
});

test("voir en tant que : la lecture (GET) reste autorisée", () => {
  assert.notEqual(proxy(req("GET", true)).status, 403);
});

test("sans session « voir en tant que » : les écritures ne sont pas touchées par le proxy", () => {
  assert.notEqual(proxy(req("POST", false)).status, 403);
});
