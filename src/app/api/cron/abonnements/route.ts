import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkCronAuth } from "@/lib/cron-auth";
import { decryptDataUrl } from "@/lib/crypto";
import { sendSubscriptionReminderEmail } from "@/lib/email";
import { priceFor, type PlanCodeValue } from "@/lib/console/pricing";
import { recordHeartbeat } from "@/lib/console/heartbeat";
import { logError } from "@/lib/console/errors";

export const dynamic = "force-dynamic";

const DAY = 24 * 60 * 60 * 1000;
const REMINDER_DAYS = [7, 1];

/**
 * Cron quotidien des abonnements (protégé par CRON_SECRET) :
 * 1. essai dépassé → statut EXPIRE (accès très limité) ;
 * 2. période payée dépassée → statut IMPAYE (accès très limité) ;
 * 3. offre fondateurs terminée → prix catalogue ;
 * 4. rappel à l'administrateur 7 jours puis 1 jour avant l'échéance.
 *
 * L'accès limité ne dépend pas de ce cron : il est calculé à chaque action
 * à partir des dates. Le cron met seulement les statuts à jour et envoie les rappels.
 */
async function runSubscriptions(req: NextRequest) {
  const auth = checkCronAuth(req.headers.get("authorization"));
  if (auth === "unconfigured") {
    return NextResponse.json({ error: "CRON_SECRET n'est pas configuré." }, { status: 503 });
  }
  if (auth === "unauthorized") {
    return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  }

  const started = Date.now();
  const now = new Date();
  const report ={ trialsExpired: 0, unpaid: 0, founderEnded: 0, reminders: 0, reminderFailures: 0 };

  try {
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

    // Rappels : une seule fois par jour, à 7 et à 1 jour de l'échéance.
    const upcoming = await prisma.subscription.findMany({
      where: {
        OR: [
          { status: "ESSAI", trialEndDate: { gte: now, lte: new Date(now.getTime() + 8 * DAY) } },
          { status: "ACTIF", currentPeriodEnd: { gte: now, lte: new Date(now.getTime() + 8 * DAY) } },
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

    await recordHeartbeat("abonnements", "ok", Date.now() - started);
    return NextResponse.json({ ok: true, ...report });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erreur inconnue";
    await logError({ severity: "error", source: "cron", message: `Abonnements : ${message}` });
    await recordHeartbeat("abonnements", "error", Date.now() - started, message);
    return NextResponse.json({ error: "Échec du traitement des abonnements." }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  return runSubscriptions(req);
}
