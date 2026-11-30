import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";

/**
 * Journal des actions de la console. Écriture seule : aucune fonction de
 * modification ni de suppression n'existe. Chaque entrée garde l'état avant et
 * après (JSON), l'IP et le navigateur de l'auteur.
 */
export async function logConsoleAudit(params: {
  actorId: string;
  orgId: string;
  action: string;
  entityType: string;
  entityId: string;
  before?: unknown;
  after?: unknown;
}) {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
  const userAgent = h.get("user-agent")?.slice(0, 300) || null;

  await prisma.auditLog.create({
    data: {
      orgId: params.orgId,
      userId: params.actorId,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      before: params.before === undefined ? null : JSON.stringify(params.before),
      after: params.after === undefined ? null : JSON.stringify(params.after),
      ip,
      userAgent,
    },
  });
}
