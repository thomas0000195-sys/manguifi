import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getOps } from "@/lib/console/ops";

/**
 * Compteurs publics pour le site : seuls trois totaux, mis en cache une heure.
 * Désactivable depuis la console (Exploitation). Aucune autre donnée n'est exposée.
 */
export const revalidate = 3600;

export async function GET() {
  const ops = await getOps();
  if (!ops.publicCounters) return NextResponse.json({ error: "Non disponible." }, { status: 404 });
  const REAL = { isDemo: false, deletedAt: null, users: { none: { role: "SUPER_ADMIN" as const } } };
  const [companies, employees, punches] = await Promise.all([
    prisma.organization.count({ where: REAL }),
    prisma.employee.count({ where: { org: REAL } }),
    prisma.attendance.count({ where: { org: REAL } }),
  ]);
  return NextResponse.json(
    { companies, employees, punches },
    { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=600" } }
  );
}
