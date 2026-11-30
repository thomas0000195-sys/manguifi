import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import { decryptDataUrl } from "@/lib/crypto";
import { sendFounderSummaryEmail } from "@/lib/email";

/** Empreinte d'appareil : navigateur seul (l'adresse IP change d'un réseau à l'autre, elle n'entre pas dans l'empreinte). */
export function deviceKeyOf(userAgent: string): string {
  return createHash("sha256").update(userAgent || "inconnu").digest("hex").slice(0, 32);
}

/**
 * Enregistre une connexion à la console. Si l'appareil n'a jamais servi, envoie
 * une alerte par e-mail au membre concerné. N'empêche jamais la connexion.
 */
export async function recordConsoleLogin(userId: string) {
  try {
    const h = await headers();
    const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
    const userAgent = (h.get("user-agent") ?? "").slice(0, 300);
    const deviceKey = deviceKeyOf(userAgent);
    const known = await prisma.consoleLogin.findFirst({ where: { userId, deviceKey }, select: { id: true } });
    await prisma.consoleLogin.create({ data: { userId, ip, userAgent, deviceKey } });
    if (!known) {
      const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
      if (user?.email) {
        const to = decryptDataUrl(user.email);
        await sendFounderSummaryEmail(
          to,
          "Nouvelle connexion à la console Manguifi",
          `Une connexion à la console vient d'être faite depuis un appareil inconnu.\nDate : ${new Date().toISOString()}\nAdresse IP : ${ip ?? "inconnue"}\nNavigateur : ${userAgent.slice(0, 120)}\n\nSi ce n'est pas vous, révoquez les sessions depuis la page Sécurité.`
        );
      }
    }
  } catch {
    // La trace de connexion ne doit jamais bloquer la connexion.
  }
}
