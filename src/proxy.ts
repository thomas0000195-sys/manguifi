import { NextRequest, NextResponse } from "next/server";

/**
 * Content-Security-Policy avec nonce par requête (documentation Next.js,
 * « Content Security Policy »). Remplace la directive `script-src 'unsafe-inline'`
 * de next.config.ts : seuls les scripts portant le nonce s'exécutent.
 *
 * style-src garde 'unsafe-inline' : le HTML rendu côté serveur contient des
 * attributs style="" (une dizaine de chaînes distinctes, vues sur /dashboard,
 * /employes, /rapports, /parametres, /equipes). Un nonce ne les couvre pas et
 * les hashes ne suffisent pas sans 'unsafe-hashes'. Voir docs/securite/csp.md.
 *
 * Les pages doivent être rendues dynamiquement pour recevoir un nonce
 * (voir `export const dynamic` dans src/app/layout.tsx).
 */
export function proxy(request: NextRequest) {
  // « Voir en tant que » : lecture seule. Toute écriture (action serveur, route
  // POST, PUT, PATCH, DELETE) est refusée tant que le cookie de session est présent.
  // Le cookie est signé et daté côté serveur : le blocage ne peut que retirer des droits.
  const isReadOnly = request.method !== "GET" && request.method !== "HEAD";
  if (isReadOnly && request.cookies.has("manguifi_viewas")) {
    return new NextResponse("Lecture seule : aucune modification pendant une session « voir en tant que ».", {
      status: 403,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";

  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: "/((?!_next/static|_next/image|icons/|manifest.webmanifest|sw.js|offline.html|favicon.ico|.well-known/).*)",
};
