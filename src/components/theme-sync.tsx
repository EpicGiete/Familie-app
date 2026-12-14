"use client";

import { useEffect } from "react";
import { resolveTheme, type ThemeConfig } from "@/lib/themes";

// Houdt het thema bij terwijl de app openstaat: bij zonsopgang en -ondergang,
// en wanneer het toestel van lichte naar donkere modus gaat.
export function ThemeSync({ config }: { config: ThemeConfig }) {
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const id = resolveTheme(config, Date.now(), media.matches);
      const root = document.documentElement;
      if (root.dataset.theme !== id) root.dataset.theme = id;
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", config.colors[id] ?? "");
    };
    apply();
    const timer = window.setInterval(apply, 60_000);
    media.addEventListener("change", apply);
    document.addEventListener("visibilitychange", apply);
    return () => {
      window.clearInterval(timer);
      media.removeEventListener("change", apply);
      document.removeEventListener("visibilitychange", apply);
    };
  }, [config]);
  return null;
}
