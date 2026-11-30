import { prisma } from "@/lib/prisma";

/** Réglages d'exploitation, stockés dans PlatformSetting (clé « ops »). */
export type Ops = {
  maintenance: { enabled: boolean; global: boolean; message: string; companyIds: string[] };
  appVersion: { minimum: string; recommended: string; storeUrl: string };
  rollout: { percent: number; pilotIds: string[] };
  quotas: { neon: { used: number; limit: number }; resend: { used: number; limit: number }; whatsapp: { usedFcfa: number; limitFcfa: number }; vercel: { usedPercent: number } };
  /** Compteurs publics (site manguifi.tech) : désactivés par défaut. */
  publicCounters: boolean;
};

export const DEFAULT_OPS: Ops = {
  maintenance: { enabled: false, global: false, message: "Manguifi est en maintenance. Merci de patienter quelques minutes.", companyIds: [] },
  appVersion: { minimum: "1.0.0", recommended: "1.0.0", storeUrl: "" },
  rollout: { percent: 100, pilotIds: [] },
  quotas: { neon: { used: 0, limit: 0.5 }, resend: { used: 0, limit: 3000 }, whatsapp: { usedFcfa: 0, limitFcfa: 0 }, vercel: { usedPercent: 0 } },
  publicCounters: false,
};

export async function getOps(): Promise<Ops> {
  const row = await prisma.platformSetting.findUnique({ where: { key: "ops" } });
  const stored = (row?.value ?? {}) as Partial<Ops>;
  return { ...DEFAULT_OPS, ...stored, maintenance: { ...DEFAULT_OPS.maintenance, ...(stored.maintenance ?? {}) }, appVersion: { ...DEFAULT_OPS.appVersion, ...(stored.appVersion ?? {}) }, rollout: { ...DEFAULT_OPS.rollout, ...(stored.rollout ?? {}) }, quotas: { ...DEFAULT_OPS.quotas, ...(stored.quotas ?? {}) } };
}

/** Message de maintenance pour une entreprise, ou null si l'application est accessible. */
export async function maintenanceFor(orgId: string): Promise<string | null> {
  const ops = await getOps();
  const m = ops.maintenance;
  if (!m.enabled) return null;
  if (m.global || m.companyIds.includes(orgId)) return m.message;
  return null;
}

/** Quotas à 80 % ou plus de leur limite, pour une alerte. */
export function quotaAlerts(q: Ops["quotas"]): string[] {
  const out: string[] = [];
  const check = (label: string, used: number, limit: number) => { if (limit > 0 && used / limit >= 0.8) out.push(`${label} : ${Math.round((used / limit) * 100)} % de la limite`); };
  check("Stockage Neon", q.neon.used, q.neon.limit);
  check("E-mails Resend", q.resend.used, q.resend.limit);
  check("WhatsApp", q.whatsapp.usedFcfa, q.whatsapp.limitFcfa);
  if (q.vercel.usedPercent >= 80) out.push(`Vercel : ${q.vercel.usedPercent} % de la limite`);
  return out;
}

/** Une version « a-b-c » est inférieure à une autre si elle est plus petite, composante par composante. */
export function versionLower(a: string, b: string): boolean {
  const pa = a.split(".").map(Number), pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] ?? 0, y = pb[i] ?? 0;
    if (x !== y) return x < y;
  }
  return false;
}
