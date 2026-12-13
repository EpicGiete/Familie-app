"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const timeFmt = new Intl.DateTimeFormat("nl-BE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Brussels" });
const dateFmt = new Intl.DateTimeFormat("nl-BE", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Brussels" });

/** Klok en datum; ververst ook elke 5 minuten de pagina (en meteen na middernacht). */
export function WallClock() {
  const router = useRouter();
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const first = setTimeout(() => setNow(new Date()), 0);
    let day = new Date().toDateString();
    const tick = setInterval(() => {
      const d = new Date();
      setNow(d);
      if (d.toDateString() !== day) {
        day = d.toDateString();
        router.refresh();
      }
    }, 1000);
    const refresh = setInterval(() => router.refresh(), 5 * 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(tick);
      clearInterval(refresh);
    };
  }, [router]);
  return (
    <div>
      <div className="text-7xl font-light tabular-nums tracking-tight lg:text-8xl" suppressHydrationWarning>
        {now ? timeFmt.format(now) : "--:--"}
      </div>
      <div className="mt-1 text-2xl text-slate-300 first-letter:uppercase" suppressHydrationWarning>
        {now ? dateFmt.format(now) : ""}
      </div>
    </div>
  );
}

/** Houdt het scherm wakker en biedt een knop voor volledig scherm. */
export function WallControls() {
  const [full, setFull] = useState(false);
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    const request = async () => {
      try {
        if (nav.wakeLock && document.visibilityState === "visible") lock = await nav.wakeLock.request("screen");
      } catch {
        /* niet ondersteund of geweigerd */
      }
    };
    request();
    const onVisible = () => document.visibilityState === "visible" && request();
    const onFull = () => setFull(!!document.fullscreenElement);
    document.addEventListener("visibilitychange", onVisible);
    document.addEventListener("fullscreenchange", onFull);
    return () => {
      lock?.release().catch(() => {});
      document.removeEventListener("visibilitychange", onVisible);
      document.removeEventListener("fullscreenchange", onFull);
    };
  }, []);
  if (full) return null;
  return (
    <button
      type="button"
      onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})}
      className="rounded-full border border-slate-600 px-3 py-1 text-sm text-slate-300 hover:bg-slate-800"
    >
      ⛶ Volledig scherm
    </button>
  );
}
