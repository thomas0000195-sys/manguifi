import { prisma } from "./prisma";

/** Annonces visibles pour une entreprise à cet instant : période en cours et ciblage. */
export async function getActiveAnnouncements(orgId: string, now: Date = new Date()) {
  return prisma.announcement.findMany({
    where: {
      startsAt: { lte: now },
      endsAt: { gt: now },
      OR: [{ orgIds: { equals: [] } }, { orgIds: { has: orgId } }],
    },
    orderBy: { startsAt: "desc" },
    take: 3,
    select: { id: true, message: true },
  });
}

/** Découpe une liste d'identifiants saisie (un par ligne ou séparés par des virgules). */
export function parseOrgIds(raw: string): string[] {
  return raw
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}
