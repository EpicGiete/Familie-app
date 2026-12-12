import Link from "next/link";
import type { CalendarEntry } from "@/lib/calendar";
import { formatTime } from "@/lib/time";

export function EntryLine({ entry, showLink }: { entry: CalendarEntry; showLink: boolean }) {
  const time = entry.allDay ? "Hele dag" : `${formatTime(entry.start)} – ${formatTime(entry.end)}`;
  const body = (
    <div className="flex gap-3 rounded-xl border border-slate-200 bg-white p-3 hover:border-indigo-300">
      <span className="mt-1 h-3 w-3 shrink-0 rounded-full" style={{ background: entry.color }} />
      <div className="min-w-0 flex-1">
        <div className="font-medium">{entry.title}</div>
        <div className="text-sm text-slate-500">
          {time}
          {entry.location && ` · ${entry.location}`}
        </div>
        <div className="mt-1 flex flex-wrap gap-1 text-xs">
          {entry.members.length === 0 && entry.kind === "event" && (
            <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-indigo-700">Hele gezin</span>
          )}
          {entry.members.map((m) => (
            <span key={m.id} className="rounded-full px-2 py-0.5 text-white" style={{ background: m.color }}>
              {m.name}
            </span>
          ))}
          {entry.source && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">📎 {entry.source}</span>}
        </div>
      </div>
    </div>
  );
  return showLink && entry.kind === "event" ? <Link href={`/agenda/${entry.id}`}>{body}</Link> : body;
}
