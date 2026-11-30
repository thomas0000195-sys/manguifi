import { NextResponse } from "next/server";
import { getOps } from "@/lib/console/ops";

export const dynamic = "force-dynamic";

/** Versions de l'application mobile. Public et sans donnée personnelle : lu au démarrage de l'application. */
export async function GET() {
  const ops = await getOps();
  return NextResponse.json({ minimum: ops.appVersion.minimum, recommended: ops.appVersion.recommended, storeUrl: ops.appVersion.storeUrl }, { headers: { "Cache-Control": "public, max-age=300" } });
}
