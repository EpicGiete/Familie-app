"use client";

import { useState } from "react";
import type { Command, EnergySnapshot, HomeDevice } from "@/lib/home/client-types";

type Run = (id: string, cmd: Command) => void;
type TileProps = { device: HomeDevice; run: Run; canWrite: boolean; big?: boolean; showRoom?: boolean };

const ICON: Record<string, [string, string]> = {
  light: ["💡", "💡"],
  switch: ["🔌", "🔌"],
  cover: ["🪟", "🪟"],
  climate: ["🌡️", "🌡️"],
  media: ["🔈", "🎵"],
};

/** Schuifbalk die pas een opdracht stuurt bij loslaten, zodat we het toestel niet overspoelen. */
function Slider({ value, onCommit, disabled, label }: { value: number; onCommit: (v: number) => void; disabled: boolean; label: string }) {
  const [local, setLocal] = useState<number | null>(null);
  const commit = () => {
    if (local !== null) onCommit(local);
    setLocal(null);
  };
  return (
    <input
      type="range"
      min={0}
      max={100}
      step={5}
      aria-label={label}
      disabled={disabled}
      value={local ?? value}
      onChange={(e) => setLocal(Number(e.target.value))}
      onPointerUp={commit}
      onKeyUp={commit}
      onTouchEnd={commit}
      className="w-full accent-amber-500"
    />
  );
}

export function DeviceTile({ device: d, run, canWrite, big, showRoom }: TileProps) {
  const active = d.kind === "climate" ? false : !!d.on;
  const base = `rounded-2xl border p-4 transition ${big ? "min-h-36" : "min-h-28"} ${
    active ? "border-amber-300 bg-amber-50" : "border-slate-200 bg-white"
  } ${d.available ? "" : "opacity-50"}`;
  const disabled = !canWrite || !d.available;
  const title = (
    <div className="min-w-0">
      <div className={`truncate font-medium ${big ? "text-lg" : ""}`}>{d.name}</div>
      <div className="truncate text-sm text-slate-500">
        {showRoom && d.room ? `${d.room} · ` : ""}
        {status(d)}
      </div>
    </div>
  );

  if (d.kind === "light" || d.kind === "switch") {
    return (
      <div className={base}>
        <button
          type="button"
          disabled={disabled}
          onClick={() => run(d.id, { action: "toggle" })}
          className="flex w-full items-start gap-3 text-left disabled:cursor-default"
          aria-pressed={!!d.on}
        >
          <span className={`text-2xl ${d.on ? "" : "grayscale"}`}>{ICON[d.kind][1]}</span>
          {title}
        </button>
        {d.kind === "light" && d.dimmable && (
          <div className="mt-3">
            <Slider label={`Helderheid ${d.name}`} value={d.on ? (d.level ?? 0) : 0} disabled={disabled} onCommit={(v) => run(d.id, { action: "level", value: v })} />
          </div>
        )}
      </div>
    );
  }

  if (d.kind === "cover") {
    return (
      <div className={base}>
        <div className="flex items-start gap-3">
          <span className="text-2xl">🪟</span>
          {title}
        </div>
        <div className="mt-3 flex gap-2">
          {(
            [
              ["open", "▲", "Open"],
              ["stop", "■", "Stop"],
              ["close", "▼", "Dicht"],
            ] as const
          ).map(([action, icon, label]) => (
            <button key={action} type="button" disabled={disabled} aria-label={`${label} ${d.name}`} onClick={() => run(d.id, { action })} className="btn-secondary flex-1 px-2 py-1">
              {icon}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (d.kind === "climate") {
    const target = d.targetTemp ?? 20;
    return (
      <div className={base}>
        <div className="flex items-start gap-3">
          <span className="text-2xl">🌡️</span>
          {title}
        </div>
        <div className="mt-3 flex items-center justify-between gap-2">
          <button type="button" disabled={disabled} aria-label={`Kouder ${d.name}`} onClick={() => run(d.id, { action: "target_temp", value: target - 0.5 })} className="btn-secondary px-3 py-1">
            −
          </button>
          <span className="text-lg font-semibold tabular-nums">{dec(target)}°</span>
          <button type="button" disabled={disabled} aria-label={`Warmer ${d.name}`} onClick={() => run(d.id, { action: "target_temp", value: target + 0.5 })} className="btn-secondary px-3 py-1">
            +
          </button>
        </div>
      </div>
    );
  }

  if (d.kind === "media") {
    return (
      <div className={`${base} ${d.on ? "border-emerald-300 bg-emerald-50" : ""}`}>
        <div className="flex items-start gap-3">
          <span className="text-2xl">{d.on ? "🎵" : "🔈"}</span>
          <div className="min-w-0">
            <div className={`truncate font-medium ${big ? "text-lg" : ""}`}>
              {d.name}
              {d.room && d.name !== d.room ? <span className="font-normal text-slate-500"> · {d.room}</span> : null}
            </div>
            <div className="truncate text-sm text-slate-500">{d.title ? `${d.title}${d.artist ? ` · ${d.artist}` : ""}` : "Niets aan het spelen"}</div>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <button type="button" disabled={disabled} aria-label="Vorige" onClick={() => run(d.id, { action: "previous" })} className="btn-secondary px-2 py-1">
            ⏮
          </button>
          <button type="button" disabled={disabled} aria-label={d.on ? "Pauzeren" : "Afspelen"} onClick={() => run(d.id, { action: "play_pause" })} className="btn-primary px-3 py-1">
            {d.on ? "⏸" : "▶"}
          </button>
          <button type="button" disabled={disabled} aria-label="Volgende" onClick={() => run(d.id, { action: "next" })} className="btn-secondary px-2 py-1">
            ⏭
          </button>
          {d.level !== undefined && (
            <Slider label={`Volume ${d.name}`} value={d.level} disabled={disabled} onCommit={(v) => run(d.id, { action: "level", value: v })} />
          )}
        </div>
      </div>
    );
  }
  return null;
}

const dec = (n: number) => n.toFixed(1).replace(".", ",");

function status(d: HomeDevice) {
  if (!d.available) return "Niet bereikbaar";
  switch (d.kind) {
    case "light":
      return d.on ? (d.dimmable && d.level ? `Aan · ${d.level}%` : "Aan") : "Uit";
    case "switch":
      return d.on ? "Aan" : "Uit";
    case "cover":
      return d.level === 100 ? "Open" : d.level === 0 ? "Dicht" : `${d.level}% open`;
    case "climate":
      return d.currentTemp != null ? `Nu ${dec(d.currentTemp)}°` : "";
    default:
      return "";
  }
}

export function SceneButtons({ scenes, run, canWrite, big }: { scenes: HomeDevice[]; run: Run; canWrite: boolean; big?: boolean }) {
  if (!scenes.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {scenes.map((s) => (
        <button
          key={s.id}
          type="button"
          disabled={!canWrite}
          onClick={() => run(s.id, { action: "activate" })}
          className={`rounded-full border border-indigo-200 bg-indigo-50 font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-60 ${big ? "px-5 py-3 text-lg" : "px-4 py-2"}`}
        >
          ✨ {s.name}
        </button>
      ))}
    </div>
  );
}

const kw = (w: number | null) => (w == null ? "–" : Math.abs(w) >= 1000 ? `${(Math.abs(w) / 1000).toFixed(1).replace(".", ",")} kW` : `${Math.round(Math.abs(w))} W`);

export function EnergyCard({ energy, big }: { energy: EnergySnapshot | null; big?: boolean }) {
  if (!energy) return null;
  const grid = energy.gridW;
  const bat = energy.batteryW;
  const items = [
    energy.solarW != null && { icon: "☀️", label: "Zonnepanelen", value: kw(energy.solarW), tone: energy.solarW > 50 ? "text-amber-600" : "text-slate-500" },
    energy.homeW != null && { icon: "🏠", label: "Verbruik", value: kw(energy.homeW), tone: "text-slate-900" },
    grid != null && {
      icon: "⚡",
      label: Math.abs(grid) < 20 ? "Net" : grid < 0 ? "Injectie net" : "Afname net",
      value: kw(grid),
      tone: Math.abs(grid) < 20 ? "text-slate-500" : grid < 0 ? "text-emerald-600" : "text-rose-600",
    },
    (bat != null || energy.batteryPct != null) && {
      icon: "🔋",
      label: bat == null || Math.abs(bat) < 20 ? "Batterij" : bat < 0 ? "Batterij laadt" : "Batterij levert",
      value: `${energy.batteryPct != null ? `${Math.round(energy.batteryPct)}%` : ""}${bat != null && Math.abs(bat) >= 20 ? ` · ${kw(bat)}` : ""}`,
      tone: "text-slate-900",
    },
  ].filter(Boolean) as { icon: string; label: string; value: string; tone: string }[];
  return (
    <div className="card">
      <h2 className={`mb-3 font-semibold ${big ? "text-lg" : ""}`}>Energie</h2>
      <div className={`grid grid-cols-2 gap-3 ${big ? "" : "sm:grid-cols-4"}`}>
        {items.map((i) => (
          <div key={i.label}>
            <div className="text-sm text-slate-500">
              {i.icon} {i.label}
            </div>
            <div className={`whitespace-nowrap font-semibold tabular-nums ${big ? "text-xl xl:text-2xl" : "text-xl"} ${i.tone}`}>{i.value}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
