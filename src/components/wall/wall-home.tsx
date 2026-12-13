"use client";

import type { HomeState } from "@/lib/home/client-types";
import { DeviceTile, EnergyCard, SceneButtons } from "@/components/home/tiles";
import { useHome } from "@/components/home/use-home";

/** Energie, scènes en favoriete toestellen op het muurscherm. */
export function WallHome({ initial, canWrite }: { initial: HomeState; canWrite: boolean }) {
  const { state, run, error } = useHome(initial, 5000);
  const visible = state.devices.filter((d) => !d.hidden);
  const scenes = visible.filter((d) => d.kind === "scene");
  const favorites = visible.filter((d) => d.favorite && d.kind !== "scene" && d.kind !== "sensor");
  return (
    <div className="space-y-4 text-slate-900">
      {(error || state.error) && <p className="rounded-lg bg-red-100 px-3 py-2 text-sm text-red-800">{error ?? state.error}</p>}
      <EnergyCard energy={state.energy} big />
      <SceneButtons scenes={scenes} run={run} canWrite={canWrite} big />
      {favorites.length > 0 && (
        <div className="grid grid-cols-2 gap-3">
          {favorites.map((d) => (
            <DeviceTile key={d.id} device={d} run={run} canWrite={canWrite} big showRoom />
          ))}
        </div>
      )}
    </div>
  );
}
