"use server";

import { prisma } from "@/lib/prisma";
import { requireConsoleUser } from "@/lib/console/guard";
import { logConsoleAudit } from "@/lib/console/consoleAudit";
import { priceFor, PLAN_CODES, type PlanCodeValue } from "@/lib/console/pricing";
import { discountedPrice, promoRefusal, promoValueRefusal, type PromoKindValue } from "@/lib/console/promo";
import { revalidatePath } from "next/cache";

export type PromoState = { error?: string; success?: boolean; message?: string };

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

/** Crée un code promo. Le code est mis en majuscules et doit être unique. */
export async function createPromoAction(_prev: PromoState, formData: FormData): Promise<PromoState> {
  const actor = await requireConsoleUser("billing");
  const code = text(formData, "code").toUpperCase().replace(/\s+/g, "");
  const kind = text(formData, "kind") as PromoKindValue;
  const value = Number(text(formData, "value"));
  const durationMonths = Number(text(formData, "durationMonths") || 1);
  const validUntilRaw = text(formData, "validUntil");
  const maxUsesRaw = text(formData, "maxUses");
  const plans = formData.getAll("plans").map(String).filter((p) => (PLAN_CODES as readonly string[]).includes(p) && p !== "ENTREPRISE");

  if (!/^[A-Z0-9-]{3,20}$/.test(code)) return { error: "Code : 3 à 20 lettres, chiffres ou tirets." };
  if (kind !== "PERCENT" && kind !== "FIXED") return { error: "Type de remise invalide." };
  const valueError = promoValueRefusal(kind, value);
  if (valueError) return { error: valueError };
  if (!Number.isInteger(durationMonths) || durationMonths < 1 || durationMonths > 12) return { error: "Durée : entre 1 et 12 mois." };
  const validUntil = validUntilRaw ? new Date(validUntilRaw) : null;
  if (validUntil && Number.isNaN(validUntil.getTime())) return { error: "Date de validité invalide." };
  const maxUses = maxUsesRaw ? Number(maxUsesRaw) : null;
  if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1)) return { error: "Nombre d'utilisations : au moins 1." };

  if (await prisma.promoCode.findUnique({ where: { code } })) return { error: "Ce code existe déjà." };

  const promo = await prisma.promoCode.create({
    data: { code, kind, value, durationMonths, validUntil, maxUses, plans: plans as PlanCodeValue[], createdById: actor.id },
  });
  await logConsoleAudit({
    actorId: actor.id,
    orgId: actor.orgId,
    action: "console.promo_created",
    entityType: "PromoCode",
    entityId: promo.id,
    after: { code, kind, value, durationMonths, validUntil, maxUses, plans },
  });
  revalidatePath("/console/promos");
  return { success: true };
}

/** Active ou désactive un code. Un code désactivé ne peut plus être appliqué ; les remises déjà en cours restent. */
export async function setPromoActiveAction(_prev: PromoState, formData: FormData): Promise<PromoState> {
  const actor = await requireConsoleUser("billing");
  const id = text(formData, "id");
  const active = formData.get("active") === "true";
  const promo = await prisma.promoCode.findUnique({ where: { id }, select: { code: true, active: true } });
  if (!promo) return { error: "Code introuvable." };

  await prisma.promoCode.update({ where: { id }, data: { active } });
  await logConsoleAudit({
    actorId: actor.id,
    orgId: actor.orgId,
    action: active ? "console.promo_enabled" : "console.promo_disabled",
    entityType: "PromoCode",
    entityId: id,
    before: { active: promo.active },
    after: { active },
  });
  revalidatePath("/console/promos");
  return { success: true };
}

/**
 * Applique un code à l'abonnement d'une entreprise. Remise sur le prix
 * catalogue, pendant la durée du code. Refusé avec l'offre fondateurs et pour
 * la formule Entreprise (prix négocié).
 */
export async function applyPromoAction(_prev: PromoState, formData: FormData): Promise<PromoState> {
  const actor = await requireConsoleUser("billing");
  const orgId = text(formData, "orgId");
  const code = text(formData, "code").toUpperCase().replace(/\s+/g, "");

  const sub = await prisma.subscription.findUnique({ where: { orgId } });
  if (!sub) return { error: "Aucun abonnement : configurez la formule avant d'appliquer un code." };
  if (sub.promoCode) return { error: `Le code ${sub.promoCode} est déjà appliqué. Changez la formule pour le retirer.` };
  if (sub.isFounderOffer) return { error: "Impossible de cumuler un code promo avec l'offre fondateurs." };
  if (sub.plan === "ENTREPRISE") return { error: "Les codes promo ne s'appliquent pas à la formule Entreprise (prix négocié)." };

  const promo = await prisma.promoCode.findUnique({ where: { code } });
  if (!promo) return { error: "Code inconnu." };
  const now = new Date();
  const refusal = promoRefusal(promo, sub.plan, now);
  if (refusal) return { error: refusal };

  const base = priceFor(sub.plan as PlanCodeValue, { cycle: sub.billingCycle, founder: false });
  const price = discountedPrice(base, promo.kind, promo.value);
  const endsAt = new Date(now);
  endsAt.setUTCMonth(endsAt.getUTCMonth() + promo.durationMonths);

  // Incrément atomique : deux applications simultanées ne dépassent pas maxUses.
  const claimed = await prisma.promoCode.updateMany({
    where: { id: promo.id, active: true, ...(promo.maxUses !== null ? { usesCount: { lt: promo.maxUses } } : {}) },
    data: { usesCount: { increment: 1 } },
  });
  if (claimed.count !== 1) return { error: "Ce code vient d'atteindre son nombre d'utilisations." };

  await prisma.subscription.update({
    where: { orgId },
    data: { priceApplied: price, promoCode: promo.code, promoEndsAt: endsAt },
  });
  await logConsoleAudit({
    actorId: actor.id,
    orgId,
    action: "console.promo_applied",
    entityType: "Subscription",
    entityId: sub.id,
    before: { priceApplied: sub.priceApplied, promoCode: sub.promoCode },
    after: { priceApplied: price, promoCode: promo.code, promoEndsAt: endsAt },
  });
  revalidatePath(`/console/entreprises/${orgId}`);
  return { success: true, message: `Code ${promo.code} appliqué : ${price.toLocaleString("fr-FR")} FCFA jusqu'au ${endsAt.toLocaleDateString("fr-FR")}.` };
}
