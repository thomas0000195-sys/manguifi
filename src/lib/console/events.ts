import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";

/**
 * Événements produit (lot 5). Règle : aucune donnée personnelle. Ni nom, ni
 * téléphone, ni e-mail, ni identifiant d'employé. Seuls le nom de l'événement,
 * l'entreprise, le rôle, la plateforme et des compteurs sont conservés.
 */

const ALLOWED_EVENTS = ["site_created", "employee_created", "csv_import", "punch_recorded"] as const;
export type ProductEventName = (typeof ALLOWED_EVENTS)[number];

/** Compteurs autorisés dans les métadonnées : entiers positifs seulement. */
export type EventCounters = Partial<Record<"imported" | "rejected" | "skipped", number>>;

/** Plateforme déduite du navigateur : Android, iOS ou web. Aucun identifiant d'appareil n'est gardé. */
export async function platformFromHeaders(): Promise<string> {
  const h = await headers();
  const ua = (h.get("user-agent") ?? "").toLowerCase();
  if (ua.includes("android")) return "android";
  if (ua.includes("iphone") || ua.includes("ipad")) return "ios";
  return "web";
}

/** Enregistre un événement. N'échoue jamais : un événement perdu ne bloque pas l'action métier. */
export async function trackEvent(name: ProductEventName, params: { companyId: string; userRole: string; counters?: EventCounters }) {
  if (!(ALLOWED_EVENTS as readonly string[]).includes(name)) return;
  try {
    const platform = await platformFromHeaders();
    const metadata = params.counters
      ? Object.fromEntries(Object.entries(params.counters).filter(([, v]) => Number.isInteger(v) && (v as number) >= 0))
      : undefined;
    await prisma.productEvent.create({
      data: { companyId: params.companyId, userRole: params.userRole, eventName: name, platform, metadata },
    });
  } catch {
    // Silencieux volontairement : la mesure ne doit jamais casser l'application.
  }
}
