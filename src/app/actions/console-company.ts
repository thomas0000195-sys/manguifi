"use server";

import { prisma } from "@/lib/prisma";
import { requireConsoleUser } from "@/lib/console/guard";
import { logConsoleAudit } from "@/lib/console/consoleAudit";
import { createPasswordResetToken } from "@/lib/auth";
import { encryptDataUrl, hashEmail } from "@/lib/crypto";
import { sendPasswordResetEmail, isPlausibleEmail } from "@/lib/email";
import { PLAN_CODES, TRIAL_DAYS, priceFor, type PlanCodeValue, type BillingCycleValue } from "@/lib/console/pricing";
import { founderOfferEnd, nextPeriod } from "@/lib/console/billing";
import { revalidatePath } from "next/cache";

export type ConsoleCompanyState = { error?: string; success?: boolean; id?: string };

const PURGE_DELAY_DAYS = 30;
const PAYMENT_METHODS = ["WAVE", "ORANGE_MONEY", "VIREMENT", "ESPECES", "PAYDUNYA"] as const;

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function optional(value: string): string | null {
  return value === "" ? null : value;
}

function isPlan(value: string): value is PlanCodeValue {
  return (PLAN_CODES as readonly string[]).includes(value);
}

/** Champs légaux et de contact d'une entreprise. Le NINEA et le RCCM sont ceux du client. */
function legalFields(formData: FormData) {
  return {
    legalName: optional(text(formData, "legalName")),
    ninea: optional(text(formData, "ninea")),
    rccm: optional(text(formData, "rccm")),
    address: optional(text(formData, "address")),
    contactPhone: optional(text(formData, "contactPhone")),
    contactEmail: optional(text(formData, "contactEmail")),
    sector: optional(text(formData, "sector")),
  };
}

/** Crée une entreprise, son abonnement d'essai (30 jours) et invite l'admin par e-mail. */
export async function createCompanyAction(_prev: ConsoleCompanyState, formData: FormData): Promise<ConsoleCompanyState> {
  const actor = await requireConsoleUser("owner");
  const orgName = text(formData, "orgName");
  const adminName = text(formData, "adminName");
  const adminEmail = text(formData, "adminEmail").toLowerCase();
  const planValue = text(formData, "plan") || "BASIC";

  if (orgName.length < 2) return { error: "Le nom de l'entreprise est requis." };
  if (adminName.length < 2) return { error: "Le nom de l'administrateur est requis." };
  if (!isPlausibleEmail(adminEmail)) return { error: "Adresse e-mail de l'administrateur invalide." };
  if (!isPlan(planValue) || planValue === "ENTREPRISE") return { error: "Formule invalide. Pour Entreprise, configurez l'abonnement après création." };

  const emailHash = hashEmail(adminEmail);
  if (await prisma.user.findUnique({ where: { emailHash } })) {
    return { error: "Cette adresse e-mail a déjà un compte Manguifi." };
  }

  const now = new Date();
  const trialEnd = new Date(now.getTime() + TRIAL_DAYS * 24 * 60 * 60 * 1000);

  const org = await prisma.organization.create({
    data: {
      name: orgName,
      ...legalFields(formData),
      subscription: {
        create: {
          plan: planValue,
          billingCycle: "MENSUEL",
          priceApplied: priceFor(planValue, { cycle: "MENSUEL", founder: false }),
          status: "ESSAI",
          trialEndDate: trialEnd,
        },
      },
    },
  });

  const admin = await prisma.user.create({
    data: { orgId: org.id, email: encryptDataUrl(adminEmail), emailHash, role: "ADMIN", passwordHash: null },
  });

  // Invitation : lien de création de mot de passe, valable 30 minutes.
  const token = await createPasswordResetToken(admin.id);
  await sendPasswordResetEmail(adminEmail, token);

  await logConsoleAudit({
    actorId: actor.id,
    orgId: org.id,
    action: "console.company_created",
    entityType: "Organization",
    entityId: org.id,
    after: { name: orgName, plan: planValue, trialEndDate: trialEnd, adminEmail },
  });
  revalidatePath("/console/entreprises");
  return { success: true, id: org.id };
}

/** Modifie les informations légales et de contact. Traçé avec l'état avant et après. */
export async function updateCompanyLegalAction(_prev: ConsoleCompanyState, formData: FormData): Promise<ConsoleCompanyState> {
  const actor = await requireConsoleUser("owner");
  const orgId = text(formData, "orgId");
  const before = await prisma.organization.findUnique({ where: { id: orgId } });
  if (!before) return { error: "Entreprise introuvable." };

  const data = { ...legalFields(formData) };
  const name = text(formData, "orgName");
  if (name.length >= 2) Object.assign(data, { name });

  const after = await prisma.organization.update({ where: { id: orgId }, data });
  await logConsoleAudit({
    actorId: actor.id,
    orgId,
    action: "console.company_updated",
    entityType: "Organization",
    entityId: orgId,
    before: { name: before.name, ninea: before.ninea, rccm: before.rccm, address: before.address, contactPhone: before.contactPhone, contactEmail: before.contactEmail, sector: before.sector, legalName: before.legalName },
    after: { name: after.name, ninea: after.ninea, rccm: after.rccm, address: after.address, contactPhone: after.contactPhone, contactEmail: after.contactEmail, sector: after.sector, legalName: after.legalName },
  });
  revalidatePath(`/console/entreprises/${orgId}`);
  return { success: true };
}

/** Archive une entreprise (suppression réversible). Confirmation : nom exact. */
export async function archiveCompanyAction(_prev: ConsoleCompanyState, formData: FormData): Promise<ConsoleCompanyState> {
  const actor = await requireConsoleUser("owner");
  const orgId = text(formData, "orgId");
  const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { id: true, name: true, deletedAt: true } });
  if (!org) return { error: "Entreprise introuvable." };
  if (text(formData, "confirmation") !== org.name) return { error: "Le nom saisi ne correspond pas à celui de l'entreprise." };
  if (org.deletedAt) return { error: "Cette entreprise est déjà archivée." };

  await prisma.organization.update({ where: { id: orgId }, data: { deletedAt: new Date() } });
  await logConsoleAudit({ actorId: actor.id, orgId, action: "console.company_archived", entityType: "Organization", entityId: orgId, after: { deletedAt: new Date() } });
  revalidatePath("/console/entreprises");
  return { success: true };
}

/** Restaure une entreprise archivée. */
export async function restoreCompanyAction(_prev: ConsoleCompanyState, formData: FormData): Promise<ConsoleCompanyState> {
  const actor = await requireConsoleUser("owner");
  const orgId = text(formData, "orgId");
  const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { id: true, deletedAt: true } });
  if (!org) return { error: "Entreprise introuvable." };
  if (!org.deletedAt) return { error: "Cette entreprise n'est pas archivée." };

  await prisma.organization.update({ where: { id: orgId }, data: { deletedAt: null } });
  await logConsoleAudit({ actorId: actor.id, orgId, action: "console.company_restored", entityType: "Organization", entityId: orgId, before: { deletedAt: org.deletedAt } });
  revalidatePath("/console/entreprises");
  return { success: true };
}

/**
 * Purge définitive : seulement après 30 jours d'archive, avec confirmation
 * renforcée. Les lignes du journal de cette entreprise disparaissent avec elle
 * (cascade) : c'est le prix de la purge, à valider avant usage.
 */
export async function purgeCompanyAction(_prev: ConsoleCompanyState, formData: FormData): Promise<ConsoleCompanyState> {
  await requireConsoleUser("owner");
  const orgId = text(formData, "orgId");
  const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { name: true, deletedAt: true } });
  if (!org) return { error: "Entreprise introuvable." };
  if (!org.deletedAt) return { error: "Archivez l'entreprise avant toute purge." };
  const limit = new Date(Date.now() - PURGE_DELAY_DAYS * 24 * 60 * 60 * 1000);
  if (org.deletedAt > limit) return { error: `La purge n'est possible qu'après ${PURGE_DELAY_DAYS} jours d'archive.` };
  if (text(formData, "confirmation") !== `SUPPRIMER ${org.name}`) {
    return { error: `Pour confirmer, saisissez exactement : SUPPRIMER ${org.name}` };
  }

  await prisma.organization.delete({ where: { id: orgId } });
  return { success: true };
}

/** Crée ou modifie l'abonnement : formule, cycle, offre fondateurs, limites Entreprise. */
export async function setSubscriptionAction(_prev: ConsoleCompanyState, formData: FormData): Promise<ConsoleCompanyState> {
  const actor = await requireConsoleUser("billing");
  const orgId = text(formData, "orgId");
  const planValue = text(formData, "plan");
  const cycle = (text(formData, "cycle") || "MENSUEL") as BillingCycleValue;
  const founder = formData.get("founder") === "on";
  if (!isPlan(planValue)) return { error: "Formule invalide." };
  if (cycle !== "MENSUEL" && cycle !== "ANNUEL") return { error: "Cycle invalide." };

  const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { id: true } });
  if (!org) return { error: "Entreprise introuvable." };

  const before = await prisma.subscription.findUnique({ where: { orgId } });
  const now = new Date();

  let priceApplied: number;
  let customMaxEmployees: number | null = null;
  let customMaxSites: number | null = null;
  if (planValue === "ENTREPRISE") {
    const price = Number(text(formData, "customPrice"));
    customMaxEmployees = Number(text(formData, "customMaxEmployees")) || null;
    customMaxSites = Number(text(formData, "customMaxSites")) || null;
    if (!Number.isInteger(price) || price <= 0) return { error: "Indiquez le prix négocié (FCFA)." };
    if (!customMaxEmployees || !customMaxSites) return { error: "Indiquez les limites d'employés et de sites." };
    priceApplied = price;
  } else {
    priceApplied = priceFor(planValue, { cycle, founder: founder && cycle === "MENSUEL" });
  }

  const data = {
    plan: planValue,
    billingCycle: cycle,
    priceApplied,
    isFounderOffer: founder && cycle === "MENSUEL",
    founderOfferEndDate: founder && cycle === "MENSUEL" ? founderOfferEnd(before?.createdAt ?? now) : null,
    customMaxEmployees,
    customMaxSites,
    // Changer la formule ou le cycle retire le code promo : il doit être réappliqué.
    promoCode: null,
    promoEndsAt: null,
  };

  const after = before
    ? await prisma.subscription.update({ where: { orgId }, data })
    : await prisma.subscription.create({ data: { orgId, ...data, status: "ESSAI", trialEndDate: new Date(now.getTime() + TRIAL_DAYS * 24 * 60 * 60 * 1000) } });

  await logConsoleAudit({
    actorId: actor.id,
    orgId,
    action: before ? "console.subscription_changed" : "console.subscription_created",
    entityType: "Subscription",
    entityId: after.id,
    before: before ? { plan: before.plan, billingCycle: before.billingCycle, priceApplied: before.priceApplied, isFounderOffer: before.isFounderOffer } : null,
    after: { plan: after.plan, billingCycle: after.billingCycle, priceApplied: after.priceApplied, isFounderOffer: after.isFounderOffer, customMaxEmployees: after.customMaxEmployees, customMaxSites: after.customMaxSites },
  });
  revalidatePath(`/console/entreprises/${orgId}`);
  return { success: true };
}

/** Prolonge l'essai de 7, 15 ou 30 jours, à partir de la fin actuelle (ou de maintenant si elle est dépassée). */
export async function extendTrialAction(_prev: ConsoleCompanyState, formData: FormData): Promise<ConsoleCompanyState> {
  const actor = await requireConsoleUser("billing");
  const orgId = text(formData, "orgId");
  const days = Number(text(formData, "days"));
  if (![7, 15, 30].includes(days)) return { error: "Durée invalide (7, 15 ou 30 jours)." };

  const sub = await prisma.subscription.findUnique({ where: { orgId } });
  if (!sub) return { error: "Aucun abonnement : configurez la formule avant de prolonger l'essai." };

  const now = new Date();
  const from = sub.trialEndDate && sub.trialEndDate > now ? sub.trialEndDate : now;
  const trialEndDate = new Date(from.getTime() + days * 24 * 60 * 60 * 1000);
  await prisma.subscription.update({ where: { orgId }, data: { trialEndDate, status: "ESSAI" } });

  await logConsoleAudit({
    actorId: actor.id,
    orgId,
    action: "console.trial_extended",
    entityType: "Subscription",
    entityId: sub.id,
    before: { trialEndDate: sub.trialEndDate, status: sub.status },
    after: { trialEndDate, status: "ESSAI", days },
  });
  revalidatePath(`/console/entreprises/${orgId}`);
  return { success: true };
}

/**
 * Enregistre un paiement : prolonge la période d'abonnement et attribue le
 * numéro de facture dans la même transaction (pas de trou en cas d'erreur).
 */
export async function recordPaymentAction(_prev: ConsoleCompanyState, formData: FormData): Promise<ConsoleCompanyState> {
  const actor = await requireConsoleUser("billing");
  const orgId = text(formData, "orgId");
  const amount = Number(text(formData, "amount"));
  const method = text(formData, "method");
  const reference = optional(text(formData, "reference"));

  if (!Number.isInteger(amount) || amount <= 0) return { error: "Montant invalide." };
  if (!(PAYMENT_METHODS as readonly string[]).includes(method)) return { error: "Mode de paiement invalide." };

  const sub = await prisma.subscription.findUnique({ where: { orgId } });
  if (!sub) return { error: "Aucun abonnement : configurez la formule avant d'enregistrer un paiement." };

  const now = new Date();
  const period = nextPeriod(now, sub.currentPeriodEnd, sub.billingCycle);

  const payment = await prisma.$transaction(async (tx) => {
    // Verrou de session : deux paiements simultanés ne peuvent pas prendre le même numéro.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(884422)`;
    const last = await tx.payment.aggregate({ _max: { invoiceNumber: true } });
    const created = await tx.payment.create({
      data: {
        subscriptionId: sub.id,
        amount,
        method: method as (typeof PAYMENT_METHODS)[number],
        reference,
        periodCoveredStart: period.start,
        periodCoveredEnd: period.end,
        recordedById: actor.id,
        invoiceNumber: (last._max.invoiceNumber ?? 0) + 1,
      },
    });
    await tx.subscription.update({
      where: { id: sub.id },
      data: { status: "ACTIF", currentPeriodStart: period.start, currentPeriodEnd: period.end, trialEndDate: null },
    });
    return created;
  });

  await logConsoleAudit({
    actorId: actor.id,
    orgId,
    action: "console.payment_recorded",
    entityType: "Payment",
    entityId: payment.id,
    after: { amount, method, reference, invoiceNumber: payment.invoiceNumber, periodCoveredStart: period.start, periodCoveredEnd: period.end },
  });
  revalidatePath(`/console/entreprises/${orgId}`);
  return { success: true, id: payment.id };
}

/** Note interne horodatée du super admin (suivi commercial). */
export async function addCompanyNoteAction(_prev: ConsoleCompanyState, formData: FormData): Promise<ConsoleCompanyState> {
  const actor = await requireConsoleUser("owner");
  const orgId = text(formData, "orgId");
  const body = text(formData, "body");
  if (body.length < 2) return { error: "La note est vide." };
  if (body.length > 2000) return { error: "La note est trop longue (2000 caractères maximum)." };

  const note = await prisma.companyNote.create({ data: { orgId, authorId: actor.id, body } });
  await logConsoleAudit({ actorId: actor.id, orgId, action: "console.note_added", entityType: "CompanyNote", entityId: note.id });
  revalidatePath(`/console/entreprises/${orgId}`);
  return { success: true, id: note.id };
}

const FEATURE_KEYS = ["PAYROLL_EXPORT", "MULTI_SITE", "ADVANCED_REPORTS"] as const;
type FeatureKeyValue = (typeof FEATURE_KEYS)[number];

/** Dérogation temporaire : employés et/ou sites en plus, jusqu'à une date (1 à 90 jours). */
export async function grantDerogationAction(_prev: ConsoleCompanyState, formData: FormData): Promise<ConsoleCompanyState> {
  const actor = await requireConsoleUser("billing");
  const orgId = text(formData, "orgId");
  const extraEmployees = Number(text(formData, "extraEmployees") || 0);
  const extraSites = Number(text(formData, "extraSites") || 0);
  const days = Number(text(formData, "days"));
  const reason = text(formData, "reason");

  if (!Number.isInteger(extraEmployees) || extraEmployees < 0 || extraEmployees > 500) return { error: "Employés en plus : entre 0 et 500." };
  if (!Number.isInteger(extraSites) || extraSites < 0 || extraSites > 50) return { error: "Sites en plus : entre 0 et 50." };
  if (extraEmployees === 0 && extraSites === 0) return { error: "Indiquez au moins un employé ou un site en plus." };
  if (!Number.isInteger(days) || days < 1 || days > 90) return { error: "Durée : entre 1 et 90 jours." };
  if (reason.length < 5) return { error: "Indiquez la raison de la dérogation." };

  const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { id: true } });
  if (!org) return { error: "Entreprise introuvable." };

  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  const derogation = await prisma.limitException.create({
    data: { orgId, extraEmployees, extraSites, expiresAt, reason, createdById: actor.id },
  });
  await logConsoleAudit({
    actorId: actor.id,
    orgId,
    action: "console.derogation_granted",
    entityType: "LimitException",
    entityId: derogation.id,
    after: { extraEmployees, extraSites, expiresAt, reason },
  });
  revalidatePath(`/console/entreprises/${orgId}`);
  return { success: true, id: derogation.id };
}

/** Met fin à une dérogation maintenant (la ligne est conservée pour l'historique). */
export async function revokeDerogationAction(_prev: ConsoleCompanyState, formData: FormData): Promise<ConsoleCompanyState> {
  const actor = await requireConsoleUser("billing");
  const orgId = text(formData, "orgId");
  const id = text(formData, "id");
  const current = await prisma.limitException.findFirst({ where: { id, orgId } });
  if (!current) return { error: "Dérogation introuvable." };
  if (current.expiresAt <= new Date()) return { error: "Cette dérogation est déjà terminée." };

  await prisma.limitException.update({ where: { id }, data: { expiresAt: new Date() } });
  await logConsoleAudit({
    actorId: actor.id,
    orgId,
    action: "console.derogation_revoked",
    entityType: "LimitException",
    entityId: id,
    before: { expiresAt: current.expiresAt },
    after: { expiresAt: new Date() },
  });
  revalidatePath(`/console/entreprises/${orgId}`);
  return { success: true };
}

/** Active ou désactive un module pour une entreprise. */
export async function setFeatureAction(_prev: ConsoleCompanyState, formData: FormData): Promise<ConsoleCompanyState> {
  const actor = await requireConsoleUser("billing");
  const orgId = text(formData, "orgId");
  const feature = text(formData, "feature");
  const enabled = formData.get("enabled") === "on";
  if (!(FEATURE_KEYS as readonly string[]).includes(feature)) return { error: "Module inconnu." };

  const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { id: true } });
  if (!org) return { error: "Entreprise introuvable." };

  const key = feature as FeatureKeyValue;
  const before = await prisma.companyFeature.findUnique({ where: { orgId_feature: { orgId, feature: key } } });
  await prisma.companyFeature.upsert({
    where: { orgId_feature: { orgId, feature: key } },
    create: { orgId, feature: key, enabled, updatedById: actor.id },
    update: { enabled, updatedById: actor.id },
  });
  await logConsoleAudit({
    actorId: actor.id,
    orgId,
    action: enabled ? "console.feature_enabled" : "console.feature_disabled",
    entityType: "CompanyFeature",
    entityId: `${orgId}:${key}`,
    before: { enabled: before?.enabled ?? false },
    after: { enabled },
  });
  revalidatePath(`/console/entreprises/${orgId}`);
  return { success: true };
}
