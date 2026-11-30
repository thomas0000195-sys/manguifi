import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { getAuthSecret } from "@/lib/secrets";

/**
 * « Voir en tant que » : le super admin consulte l'espace d'une entreprise
 * comme son administrateur, en lecture seule, pendant 30 minutes maximum.
 *
 * Le cookie est signé et daté. La lecture seule est imposée par proxy.ts :
 * toute requête qui n'est pas GET ou HEAD est refusée pendant la session.
 */

export const VIEWAS_COOKIE = "manguifi_viewas";
export const VIEWAS_MINUTES = 30;
const AUDIENCE = "viewas";

function key() {
  return new TextEncoder().encode(getAuthSecret());
}

export type ViewAsSession = { userId: string; orgId: string; actorId: string; expiresAt: Date };

export async function startViewAsCookie(input: { userId: string; orgId: string; actorId: string }) {
  const expiresAt = new Date(Date.now() + VIEWAS_MINUTES * 60 * 1000);
  const token = await new SignJWT({ userId: input.userId, orgId: input.orgId, actorId: input.actorId })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${VIEWAS_MINUTES}m`)
    .sign(key());
  const store = await cookies();
  store.set(VIEWAS_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: VIEWAS_MINUTES * 60,
  });
  return expiresAt;
}

/** Session « voir en tant que » en cours, ou null (absente, expirée ou altérée). */
export async function readViewAs(): Promise<ViewAsSession | null> {
  const store = await cookies();
  const token = store.get(VIEWAS_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { audience: AUDIENCE });
    if (typeof payload.userId !== "string" || typeof payload.orgId !== "string" || typeof payload.actorId !== "string") return null;
    return {
      userId: payload.userId,
      orgId: payload.orgId,
      actorId: payload.actorId,
      expiresAt: new Date((payload.exp ?? 0) * 1000),
    };
  } catch {
    return null;
  }
}

export async function stopViewAsCookie() {
  const store = await cookies();
  store.delete(VIEWAS_COOKIE);
}
