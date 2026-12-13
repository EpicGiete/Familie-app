"use client";

import { useActionState } from "react";
import { updateDevice } from "@/app/actions/home";
import type { HomeDevice } from "@/lib/home/client-types";

const KIND: Record<string, string> = { light: "Licht", switch: "Schakelaar", cover: "Rolluik", climate: "Thermostaat", media: "Sonos/muziek", scene: "Scène", sensor: "Sensor" };

export function DeviceRow({ device: d }: { device: HomeDevice }) {
  const [state, action, pending] = useActionState(updateDevice, undefined);
  return (
    <form action={action} className="grid grid-cols-2 items-center gap-2 border-b border-slate-100 py-3 last:border-0 md:grid-cols-[1.4fr_1fr_1fr_auto_auto_4rem_auto]">
      <input type="hidden" name="id" value={d.id} />
      <div className="col-span-2 min-w-0 md:col-span-1">
        <div className="truncate text-sm font-medium">{d.originalName}</div>
        <div className="truncate text-xs text-slate-500">
          {KIND[d.kind]} · {d.id}
        </div>
      </div>
      <input className="input py-1 text-sm" name="name" placeholder="Eigen naam" defaultValue={d.name !== d.originalName ? d.name : ""} aria-label="Eigen naam" />
      <input className="input py-1 text-sm" name="room" list="ruimtes" placeholder={d.originalRoom ?? "Ruimte"} defaultValue={d.room !== d.originalRoom ? (d.room ?? "") : ""} aria-label="Ruimte" />
      <label className="flex items-center gap-1 text-sm">
        <input type="checkbox" name="favorite" defaultChecked={d.favorite} /> Muur
      </label>
      <label className="flex items-center gap-1 text-sm">
        <input type="checkbox" name="hidden" defaultChecked={d.hidden} /> Verbergen
      </label>
      <input className="input py-1 text-sm" name="sort" type="number" min={0} defaultValue={d.sort} aria-label="Volgorde" title="Volgorde (lager = eerst)" />
      <button className="btn-secondary px-3 py-1 text-sm" disabled={pending}>
        {pending ? "…" : state?.ok ? "✓" : "Bewaar"}
      </button>
      {state?.error && <p className="col-span-full text-sm text-red-700">{state.error}</p>}
    </form>
  );
}
