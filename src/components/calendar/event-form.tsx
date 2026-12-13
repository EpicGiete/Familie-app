"use client";

import { useActionState, useState } from "react";
import { saveEvent } from "@/app/actions/calendar";
import { Field } from "@/components/action-form";
import type { Member } from "@/lib/calendar";

export type EventFormValues = {
  id?: string;
  title: string;
  allDay: boolean;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  location: string;
  notes: string;
  memberIds: string[];
};

export function EventForm({ values, people }: { values: EventFormValues; people: Member[] }) {
  const [state, action, pending] = useActionState(saveEvent, undefined);
  const [allDay, setAllDay] = useState(values.allDay);
  const [selected, setSelected] = useState(values.memberIds);
  return (
    <form action={action} className="card space-y-4">
      {values.id && <input type="hidden" name="id" value={values.id} />}
      <Field label="Titel">
        <input className="input" name="title" defaultValue={values.title} required autoFocus={!values.id} />
      </Field>
      <label className="flex items-center gap-2">
        <input type="checkbox" name="allDay" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} /> Hele dag
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Van">
          <div className="flex gap-2">
            <input className="input" type="date" name="startDate" defaultValue={values.startDate} required />
            {!allDay && <input className="input w-32" type="time" name="startTime" defaultValue={values.startTime} required />}
          </div>
        </Field>
        <Field label="Tot">
          <div className="flex gap-2">
            <input className="input" type="date" name="endDate" defaultValue={values.endDate} />
            {!allDay && <input className="input w-32" type="time" name="endTime" defaultValue={values.endTime} />}
          </div>
        </Field>
      </div>
      <fieldset>
        <legend className="mb-1 text-sm font-medium text-slate-700">Voor wie? (niets aangeduid = hele gezin)</legend>
        <div className="flex flex-wrap gap-2">
          {people.map((p) => {
            const on = selected.includes(p.id);
            return (
              <label
                key={p.id}
                className="flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1"
                style={on ? { background: p.color, borderColor: p.color, color: "white" } : { borderColor: "var(--color-slate-200)" }}
              >
                <input
                  type="checkbox"
                  name="members"
                  value={p.id}
                  checked={on}
                  onChange={() => setSelected(on ? selected.filter((x) => x !== p.id) : [...selected, p.id])}
                  className="sr-only"
                />
                <span className="h-3 w-3 rounded-full border border-snow" style={{ background: p.color }} />
                {p.name}
              </label>
            );
          })}
        </div>
      </fieldset>
      <Field label="Locatie">
        <input className="input" name="location" defaultValue={values.location} />
      </Field>
      <Field label="Notities">
        <textarea className="input min-h-24" name="notes" defaultValue={values.notes} />
      </Field>
      {state?.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      <button className="btn-primary" disabled={pending}>
        {pending ? "Even geduld…" : "Opslaan"}
      </button>
    </form>
  );
}
