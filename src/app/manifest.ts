import type { MetadataRoute } from "next";

// Maakt de app installeerbaar vanuit Chrome (telefoon, tablet, computer en muurscherm).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Familie",
    short_name: "Familie",
    description: "Alles van ons gezin op één plek",
    start_url: "/",
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: "#4f46e5",
    lang: "nl-BE",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
