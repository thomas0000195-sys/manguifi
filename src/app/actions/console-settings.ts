"use server";

import { prisma } from "@/lib/prisma";
import { requireConsoleUser } from "@/lib/console/guard";
import { logConsoleAudit } from "@/lib/console/consoleAudit";
import { isPlausibleEmail } from "@/lib/email";
import { revalidatePath } from "next/cache";

export type SettingsState = { error?: string; success?: boolean };

/** Enregistre les réglages du résumé, du taux de change et de la TVA. */
export async function saveConsoleSettingsAction(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  const actor = await requireConsoleUser("owner");
  const enabled = formData.get("enabled") === "on";
  const weekly = formData.get("weekly") === "on";
  const channel = String(formData.get("channel") ?? "email") === "whatsapp" ? "whatsapp" : "email";
  const emailRaw = String(formData.get("email") ?? "").trim();
  const usd = Number(formData.get("usd") ?? 600);
  const taxEnabled = formData.get("taxEnabled") === "on";
  const taxRate = Number(formData.get("taxRate") ?? 18);

  if (emailRaw && !isPlausibleEmail(emailRaw)) return { error: "Adresse e-mail du résumé invalide." };
  if (!Number.isFinite(usd) || usd <= 0) return { error: "Taux USD invalide." };
  if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) return { error: "Taux de TVA invalide (0 à 100)." };

  const values: Record<string, object> = {
    summary: { enabled, weekly, channel, email: emailRaw || null },
    fx: { XOF: 1, EUR: 655.957, USD: usd },
    tax: { enabled: taxEnabled, ratePercent: taxRate },
  };
  // Centre d'alertes : types activés et canal. Le push n'est pas encore branché.
  const ALERT_TYPES = ["nouveau_client", "paiement", "client_rouge", "incident_critique", "connexion_inconnue"];
  const alertChannel = String(formData.get("alertChannel") ?? "email");
  const alerts = {
    channel: ["push", "email", "resume"].includes(alertChannel) ? alertChannel : "email",
    enabled: ALERT_TYPES.filter((t) => formData.get("alert_" + t) === "on"),
  };
  await prisma.platformSetting.upsert({ where: { key: "alertPrefs" }, create: { key: "alertPrefs", value: alerts }, update: { value: alerts } });
  const highlights = String(formData.get("investorHighlights") ?? "").trim().slice(0, 1500);
  await prisma.platformSetting.upsert({ where: { key: "investorHighlights" }, create: { key: "investorHighlights", value: highlights }, update: { value: highlights } });
  for (const [key, value] of Object.entries(values)) {
    await prisma.platformSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
  }
  await logConsoleAudit({ actorId: actor.id, orgId: actor.orgId, action: "console.settings_saved", entityType: "PlatformSetting", entityId: "console", after: { enabled, weekly, channel, usd, taxEnabled, taxRate } });
  revalidatePath("/console/reglages");
  return { success: true };
}
