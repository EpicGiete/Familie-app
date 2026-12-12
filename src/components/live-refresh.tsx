"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Ververst de pagina wanneer een ander toestel iets wijzigt in een van deze onderdelen. */
export function LiveRefresh({ topics }: { topics: string[] }) {
  const router = useRouter();
  const key = topics.join(",");
  useEffect(() => {
    const wanted = new Set(key.split(","));
    const source = new EventSource("/api/live");
    let timer: ReturnType<typeof setTimeout> | undefined;
    source.onmessage = (e) => {
      if (!wanted.has(e.data)) return;
      clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 150);
    };
    // Na terugkeer naar het tabblad (bv. telefoon uit slaapstand) meteen bijwerken.
    const onVisible = () => document.visibilityState === "visible" && router.refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      source.close();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [key, router]);
  return null;
}
