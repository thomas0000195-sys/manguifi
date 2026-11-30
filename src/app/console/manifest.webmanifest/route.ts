/** Manifeste de la console : installable sur téléphone, ouverture directe sur le cockpit. */
export const dynamic = "force-static";

export function GET() {
  const manifest = {
    name: "Console Manguifi",
    short_name: "Console",
    description: "Pilotage de la plateforme Manguifi.",
    id: "/console",
    start_url: "/console",
    scope: "/console",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f4f6fb",
    theme_color: "#0b1a36",
    lang: "fr",
    icons: [
      { src: "/icons/icon-192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  return new Response(JSON.stringify(manifest), { headers: { "Content-Type": "application/manifest+json" } });
}
