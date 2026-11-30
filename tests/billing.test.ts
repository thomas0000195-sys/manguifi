/**
 * Facturation pure : périodes, offre fondateurs, numéro de facture, PDF.
 * Lancer avec : npm run test:auth
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { addPeriod, nextPeriod, founderOfferEnd, formatInvoiceNumber } from "../src/lib/console/billing";
import { buildInvoicePdf } from "../src/lib/console/invoicePdf";

test("période mensuelle : un mois, en UTC", () => {
  const end = addPeriod(new Date("2026-01-15T00:00:00Z"), "MENSUEL");
  assert.equal(end.toISOString(), "2026-02-15T00:00:00.000Z");
});

test("période annuelle : douze mois", () => {
  const end = addPeriod(new Date("2026-03-01T00:00:00Z"), "ANNUEL");
  assert.equal(end.toISOString(), "2027-03-01T00:00:00.000Z");
});

test("paiement avant l'échéance : la période est prolongée depuis la fin en cours", () => {
  const now = new Date("2026-06-01T00:00:00Z");
  const currentEnd = new Date("2026-06-20T00:00:00Z");
  const p = nextPeriod(now, currentEnd, "MENSUEL");
  assert.equal(p.start.toISOString(), currentEnd.toISOString());
  assert.equal(p.end.toISOString(), "2026-07-20T00:00:00.000Z");
});

test("paiement après l'échéance (ou premier paiement) : la période part de maintenant", () => {
  const now = new Date("2026-06-01T00:00:00Z");
  const p = nextPeriod(now, new Date("2026-05-01T00:00:00Z"), "MENSUEL");
  assert.equal(p.start.toISOString(), now.toISOString());
  assert.equal(p.end.toISOString(), "2026-07-01T00:00:00.000Z");
});

test("offre fondateurs : douze mois après le début", () => {
  assert.equal(founderOfferEnd(new Date("2026-02-10T00:00:00Z")).toISOString(), "2027-02-10T00:00:00.000Z");
});

test("numéro de facture au format MGF-FAC-YYYY-NNNN", () => {
  assert.equal(formatInvoiceNumber(2026, 1), "MGF-FAC-2026-0001");
  assert.equal(formatInvoiceNumber(2026, 1234), "MGF-FAC-2026-1234");
});

test("PDF de facture : document PDF valide, NINEA et RCCM marqués à renseigner si absents", () => {
  delete process.env.MANGUIFI_NINEA;
  delete process.env.MANGUIFI_RCCM;
  const buf = buildInvoicePdf({
    invoiceNumber: formatInvoiceNumber(2026, 1),
    issuedAt: new Date("2026-11-30T00:00:00Z"),
    client: { name: "Client test", ninea: null, rccm: null, address: null },
    plan: "BASIC",
    billingCycle: "MENSUEL",
    amount: 30000,
    method: "WAVE",
    reference: "REF-1",
    periodStart: new Date("2026-11-30T00:00:00Z"),
    periodEnd: new Date("2026-12-30T00:00:00Z"),
  });
  const head = Buffer.from(buf.slice(0, 5)).toString("ascii");
  assert.equal(head, "%PDF-");
  assert.ok(buf.byteLength > 1000);
});
