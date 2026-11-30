import { NextRequest, NextResponse } from "next/server";
import { readViewAs, stopViewAsCookie } from "@/lib/console/viewAs";
import { prisma } from "@/lib/prisma";
import { logConsoleAudit } from "@/lib/console/consoleAudit";

export const dynamic = "force-dynamic";

/**
 * Quitte la session « voir en tant que » et renvoie vers la fiche de l'entreprise.
 * GET est sans effet sur les données : il ne fait que retirer le cookie.
 */
export async function GET(req: NextRequest) {
  const current = await readViewAs();
  await stopViewAsCookie();
  if (current) {
    const org = await prisma.organization.findUnique({ where: { id: current.orgId }, select: { id: true } });
    if (org) {
      await logConsoleAudit({
        actorId: current.actorId,
        orgId: current.orgId,
        action: "console.view_as_ended",
        entityType: "Organization",
        entityId: current.orgId,
      });
      return NextResponse.redirect(new URL(`/console/entreprises/${org.id}`, req.url));
    }
  }
  return NextResponse.redirect(new URL("/console/entreprises", req.url));
}
