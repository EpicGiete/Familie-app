"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { homeCommand } from "@/app/actions/home";
import type { Command, HomeDevice, HomeState } from "@/lib/home/client-types";

/** Houdt de toestand van het huis actueel: elke paar seconden opvragen en meteen na een wijziging. */
export function useHome(initial: HomeState, intervalMs = 4000) {
  const [state, setState] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(0);

  const refresh = useCallback(async () => {
    if (busy.current > 0) return; // geen oude toestand tonen terwijl een opdracht loopt
    try {
      const res = await fetch("/api/huis", { cache: "no-store" });
      if (res.ok) setState(await res.json());
    } catch {
      /* netwerk even weg: volgende keer opnieuw */
    }
  }, []);

  useEffect(() => {
    let timer = setInterval(() => document.visibilityState === "visible" && refresh(), intervalMs);
    const source = new EventSource("/api/live");
    source.onmessage = (e) => e.data === "home" && refresh();
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      refresh();
      clearInterval(timer);
      timer = setInterval(() => document.visibilityState === "visible" && refresh(), intervalMs);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      source.close();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh, intervalMs]);

  const run = useCallback(
    async (id: string, cmd: Command) => {
      // Meteen tonen wat er gaat gebeuren, de echte toestand volgt na de opdracht.
      setState((s) => ({ ...s, devices: s.devices.map((d) => (d.id === id ? predict(d, cmd) : d)) }));
      busy.current++;
      try {
        const result = await homeCommand(id, cmd);
        setError(result.error ?? null);
      } finally {
        busy.current--;
      }
      await refresh();
    },
    [refresh],
  );

  return { state, run, error };
}

function predict(d: HomeDevice, cmd: Command): HomeDevice {
  switch (cmd.action) {
    case "toggle":
      return { ...d, on: !d.on, ...(d.kind === "cover" ? { level: d.on ? 0 : 100 } : {}) };
    case "turn_on":
      return { ...d, on: true };
    case "turn_off":
      return { ...d, on: false };
    case "level":
      return { ...d, level: cmd.value, on: d.kind === "media" ? d.on : cmd.value > 0 };
    case "open":
      return { ...d, level: 100, on: true };
    case "close":
      return { ...d, level: 0, on: false };
    case "target_temp":
      return { ...d, targetTemp: cmd.value };
    case "play_pause":
      return { ...d, on: !d.on };
    default:
      return d;
  }
}
