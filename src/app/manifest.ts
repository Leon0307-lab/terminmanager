import type { MetadataRoute } from "next";

export const dynamic = "force-static";

// App-Symbol und Name für „Zum Home-Bildschirm“ (Android/Chrome). iOS nutzt apple-icon.png.
export default function manifest(): MetadataRoute.Manifest {
  const bp = process.env.NEXT_PUBLIC_BASE_PATH || "";
  return {
    name: "Terminmanager – Avdija IT & Digitalservice",
    short_name: "Termine",
    description: "Terminverwaltung",
    start_url: `${bp}/admin/`,
    scope: `${bp}/`,
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#1656f0",
    icons: [
      { src: `${bp}/icon-192.png`, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: `${bp}/icon-512.png`, sizes: "512x512", type: "image/png", purpose: "any" },
      { src: `${bp}/icon-maskable-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
