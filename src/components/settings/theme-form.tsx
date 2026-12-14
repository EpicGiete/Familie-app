"use client";

import { useActionState, useState } from "react";
import { updateThemePrefs } from "@/app/actions/appearance";
import { THEME_MODES, THEMES, type ThemeId, type ThemeMode, type ThemePrefs } from "@/lib/themes";

function ThemePreview({ id }: { id: ThemeId }) {
  // Een klein voorbeeld dat de tokens van het thema zelf gebruikt.
  return (
    <div data-theme={id} className="pointer-events-none rounded-xl bg-slate-50 p-3 font-sans text-slate-900">
      <div className="rounded-lg border border-slate-200 bg-white p-2">
        <div className="font-heading text-sm font-semibold">Vandaag</div>
        <div className="text-xs text-slate-500">17:00 Zwemles</div>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <span className="rounded-lg bg-indigo-600 px-2 py-1 text-xs font-medium text-on-primary">Toevoegen</span>
        <span className="h-3 w-3 rounded-full bg-accent" />
      </div>
    </div>
  );
}

function ThemeChoice({ name, value, onChange, only }: { name: string; value: ThemeId; onChange: (v: ThemeId) => void; only?: "light" | "dark" }) {
  // Lichte thema's eerst bij "licht", het donkere eerst bij "donker"; alle thema's blijven kiesbaar.
  const list = only ? [...THEMES].sort((a, b) => Number(b.kind === only) - Number(a.kind === only)) : THEMES;
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {list.map((t) => (
        <label
          key={t.id}
          className={`cursor-pointer rounded-2xl border-2 bg-white p-2 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-indigo-300 ${
            value === t.id ? "border-indigo-600" : "border-slate-200 hover:border-indigo-300"
          }`}
        >
          <input type="radio" name={name} value={t.id} checked={value === t.id} onChange={() => onChange(t.id)} className="sr-only" />
          <ThemePreview id={t.id} />
          <div className="px-1 pt-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium">{t.name}</span>
              <span className="text-xs text-slate-500">{t.kind === "dark" ? "donker" : "licht"}</span>
            </div>
            <p className="text-xs text-slate-500">{t.description}</p>
          </div>
        </label>
      ))}
    </div>
  );
}

export function ThemeForm({ userId, initial, sunInfo }: { userId: string; initial: ThemePrefs; sunInfo: string }) {
  const [state, formAction, pending] = useActionState(updateThemePrefs, undefined);
  const [mode, setMode] = useState<ThemeMode>(initial.mode);
  const [light, setLight] = useState<ThemeId>(initial.light);
  const [dark, setDark] = useState<ThemeId>(initial.dark);
  const [fixed, setFixed] = useState<ThemeId>(initial.fixed);

  return (
    <form action={formAction} className="space-y-6">
      <input type="hidden" name="userId" value={userId} />
      <fieldset className="space-y-2">
        <legend className="mb-2 font-medium">Wanneer wisselt het thema?</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {THEME_MODES.map((m) => (
            <label
              key={m.id}
              className={`cursor-pointer rounded-2xl border-2 bg-white p-4 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-indigo-300 ${
                mode === m.id ? "border-indigo-600" : "border-slate-200 hover:border-indigo-300"
              }`}
            >
              <input type="radio" name="mode" value={m.id} checked={mode === m.id} onChange={() => setMode(m.id)} className="sr-only" />
              <div className="font-medium">{m.label}</div>
              <p className="text-sm text-slate-500">{m.id === "sun" ? `${m.description} ${sunInfo}` : m.description}</p>
            </label>
          ))}
        </div>
      </fieldset>

      {/* Alle keuzes worden altijd bewaard, zodat je later zonder opnieuw kiezen kan wisselen. */}
      <div className={mode === "fixed" ? "hidden" : "space-y-6"}>
        <fieldset>
          <legend className="mb-2 font-medium">Licht thema {mode === "sun" ? "(overdag)" : "(lichte modus)"}</legend>
          <ThemeChoice name="light" value={light} onChange={setLight} only="light" />
        </fieldset>
        <fieldset>
          <legend className="mb-2 font-medium">Donker thema {mode === "sun" ? "(na zonsondergang)" : "(donkere modus)"}</legend>
          <ThemeChoice name="dark" value={dark} onChange={setDark} only="dark" />
        </fieldset>
      </div>
      <div className={mode === "fixed" ? "" : "hidden"}>
        <fieldset>
          <legend className="mb-2 font-medium">Thema</legend>
          <ThemeChoice name="fixed" value={fixed} onChange={setFixed} />
        </fieldset>
      </div>

      {state?.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      {state?.ok && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">{state.ok}</p>}
      <button type="submit" disabled={pending} className="btn-primary">
        {pending ? "Even geduld…" : "Weergave bewaren"}
      </button>
    </form>
  );
}
