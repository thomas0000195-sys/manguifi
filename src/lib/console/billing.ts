/**
 * Règles de facturation pures : période couverte par un paiement, fin de
 * l'offre fondateurs, numéro de facture. Aucune base ici.
 */

import type { BillingCycleValue } from "./pricing";

/** Ajoute une période (1 mois ou 12 mois) à une date, en UTC. */
export function addPeriod(start: Date, cycle: BillingCycleValue): Date {
  const end = new Date(start.getTime());
  end.setUTCMonth(end.getUTCMonth() + (cycle === "ANNUEL" ? 12 : 1));
  return end;
}

/**
 * Période couverte par un nouveau paiement. Un paiement qui arrive avant la
 * fin de la période en cours la prolonge au lieu de la remplacer.
 */
export function nextPeriod(now: Date, currentPeriodEnd: Date | null, cycle: BillingCycleValue) {
  const start = currentPeriodEnd && currentPeriodEnd > now ? currentPeriodEnd : now;
  return { start, end: addPeriod(start, cycle) };
}

/** Fin de l'offre fondateurs : 12 mois après le début de l'abonnement. */
export function founderOfferEnd(from: Date): Date {
  const end = new Date(from.getTime());
  end.setUTCMonth(end.getUTCMonth() + 12);
  return end;
}

/** Numéro de facture au format MGF-FAC-YYYY-NNNN. */
export function formatInvoiceNumber(year: number, sequence: number): string {
  return `MGF-FAC-${year}-${String(sequence).padStart(4, "0")}`;
}
