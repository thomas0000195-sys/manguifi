import { prisma } from "@/lib/prisma";
import { decryptDataUrl } from "@/lib/crypto";
import { sendSubscriptionReminderEmail } from "@/lib/email";
import { priceFor, type PlanCodeValue } from "./pricing";

const DAY = 24 * 60 * 60 * 1000;
const REMINDER_DAYS = [7, 1];

export type SubscriptionJobReport = {
  trialsExpired: number;
  unpaid: number;
  founderEnded: number;
  reminders: number;
  reminderFailures: number;
  promoEnded: number;
};

/**
 * Tâche quotidienne des abonnements, partagée entre le cron et le bouton
 * « Lancer maintenant » de la console :
 * 1. essai dépassé → EXPIRE ; 2. période payée dépassée → IMPAYE ;
 * 3. offre fondateurs terminée → prix catalogue ; 4. rappels à 7 et 1 jour.
 * L'accès limité ne dépend pas de cette tâche : il est calculé à partir des dates.
 */
export async function runSubscriptionJob(now: Date = new Date()): Promise<SubscriptionJobReport> {
  const report: SubscriptionJobReport = { trialsExpired: 0, unpaid: 0, founderEnded: 0, reminders: 0, reminderFailures: 0, promoEnded: 0 };

  report.trialsExpired = (
    await prisma.subscription.updateMany({
      where: { status: "ESSAI", trialEndDate: { lt: now } },
      data: { status: "EXPIRE" },
    })
  ).count;

  report.unpaid = (
    await prisma.subscription.updateMany({
      where: { status: "ACTIF", currentPeriodEnd: { lt: now } },
      data: { status: "IMPAYE" },
    })
  ).count;

  const founderEnded = await prisma.subscription.findMany({
    where: { isFounderOffer: true, founderOfferEndDate: { lt: now } },
    select: { id: true, plan: true, billingCycle: true },
  });
  for (const sub of founderEnded) {
    await prisma.subscription.update({
      where: { id: sub.id },
      data: {
        isFounderOffer: false,
        founderOfferEndDate: null,
        priceApplied: priceFor(sub.plan as PlanCodeValue, { cycle: sub.billingCycle, founder: false }),
      },
    });
    report.founderEnded++;
  }

  const horizon = new Date(now.getTime() + 8 * DAY);
  const upcoming = await prisma.subscription.findMany({
    where: {
      OR: [
        { status: "ESSAI", trialEndDate: { gte: now, lte: horizon } },
        { status: "ACTIF", currentPeriodEnd: { gte: now, lte: horizon } },
      ],
    },
    include: {
      org: { select: { name: true, users: { where: { role: "ADMIN" }, take: 1, select: { email: true } } } },
    },
  });
  for (const sub of upcoming) {
    const end = sub.status === "ESSAI" ? sub.trialEndDate : sub.currentPeriodEnd;
    if (!end) continue;
    const daysLeft = Math.ceil((end.getTime() - now.getTime()) / DAY);
    if (!REMINDER_DAYS.includes(daysLeft)) continue;
    const admin = sub.org.users[0];
    if (!admin?.email) continue;
    const sent = await sendSubscriptionReminderEmail(decryptDataUrl(admin.email), {
      orgName: sub.org.name,
      daysLeft,
      kind: sub.status === "ESSAI" ? "essai" : "abonnement",
    });
    if (sent) report.reminders++;
    else report.reminderFailures++;
  }

  // Fin de remise promo : retour au prix catalogue.
  const promoEnded = await prisma.subscription.findMany({
    where: { promoCode: { not: null }, promoEndsAt: { lt: now } },
    select: { id: true, plan: true, billingCycle: true },
  });
  for (const sub of promoEnded) {
    await prisma.subscription.update({
      where: { id: sub.id },
      data: {
        promoCode: null,
        promoEndsAt: null,
        priceApplied: priceFor(sub.plan as PlanCodeValue, { cycle: sub.billingCycle, founder: false }),
      },
    });
    report.promoEnded += 1;
  }

  return report;
}
