"use client";

import type { HomeState } from "@/lib/home/client-types";
import { DeviceTile, EnergyCard, SceneButtons } from "./tiles";
import { useHome } from "./use-home";

export function HomeView({ initial, canWrite }: { initial: HomeState; canWrite: boolean }) {
  const { state, run, error } = useHome(initial);
  const visible = state.devices.filter((d) => !d.hidden);
  const scenes = visible.filter((d) => d.kind === "scene");
  const media = visible.filter((d) => d.kind === "media");
  const rooms = new Map<string, typeof visible>();
  for (const d of visible) {
    if (d.kind === "sensor" || d.kind === "scene" || d.kind === "media") continue;
    const room = d.room ?? "Overige";
    rooms.set(room, [...(rooms.get(room) ?? []), d]);
  }
  const roomList = [...rooms.entries()].sort(([a], [b]) => (a === "Overige" ? 1 : b === "Overige" ? -1 : a.localeCompare(b, "nl")));
  const lightsOn = visible.filter((d) => d.kind === "light" && d.on).length;

  return (
    <div className="space-y-6">
      {state.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">Kan {state.provider} niet bereiken: {state.error}</p>}
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <p className="text-sm text-slate-500">
        {lightsOn ? `${lightsOn} ${lightsOn === 1 ? "lamp brandt" : "lampen branden"}` : "Alle lampen zijn uit"}
        {!canWrite && " · je kan alleen kijken"}
      </p>
      <SceneButtons scenes={scenes} run={run} canWrite={canWrite} />
      <EnergyCard energy={state.energy} />
      {media.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Muziek</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {media.map((d) => (
              <DeviceTile key={d.id} device={d} run={run} canWrite={canWrite} />
            ))}
          </div>
        </section>
      )}
      {roomList.map(([room, devices]) => (
        <section key={room}>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">{room}</h2>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            {devices.map((d) => (
              <DeviceTile key={d.id} device={d} run={run} canWrite={canWrite} />
            ))}
          </div>
        </section>
      ))}
      {!state.error && state.devices.length === 0 && <p className="text-slate-500">Nog geen toestellen gevonden.</p>}
    </div>
  );
}
