import { NextRequest, NextResponse } from "next/server";
import { checkCronAuth } from "@/lib/cron-auth";
import { recordHeartbeat } from "@/lib/console/heartbeat";
import { logError } from "@/lib/console/errors";
import { runSubscriptionJob } from "@/lib/console/subscriptionJob";

export const dynamic = "force-dynamic";

/**
 * Cron quotidien des abonnements, protégé par CRON_SECRET. La logique est dans
 * runSubscriptionJob, partagée avec le bouton « Lancer maintenant » de la console.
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
  try {
    const report = await runSubscriptionJob();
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
