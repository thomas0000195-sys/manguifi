import { prisma } from "@/lib/prisma";
import { DEFAULT_FX, type CurrencyValue } from "./finance";

/** Réglages de la console, stockés en clé / valeur. Valeurs par défaut si absentes. */
export type ConsoleSettings = {
  summary: { enabled: boolean; email: string | null; weekly: boolean; channel: "email" | "whatsapp" };
  fx: Record<CurrencyValue, number>;
  tax: { enabled: boolean; ratePercent: number };
};

export const DEFAULT_SETTINGS: ConsoleSettings = {
  summary: { enabled: true, email: null, weekly: true, channel: "email" },
  fx: DEFAULT_FX,
  tax: { enabled: false, ratePercent: 18 },
};

export async function getConsoleSettings(): Promise<ConsoleSettings> {
  const rows = await prisma.platformSetting.findMany({ where: { key: { in: ["summary", "fx", "tax"] } } });
  const byKey = Object.fromEntries(rows.map((r) => [r.key, r.value])) as Record<string, unknown>;
  return {
    summary: { ...DEFAULT_SETTINGS.summary, ...((byKey.summary as object) ?? {}) },
    fx: { ...DEFAULT_SETTINGS.fx, ...((byKey.fx as object) ?? {}) },
    tax: { ...DEFAULT_SETTINGS.tax, ...((byKey.tax as object) ?? {}) },
  };
}
