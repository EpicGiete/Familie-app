import Link from "next/link";
import { requireAccess } from "@/lib/auth";
import { hasAccess } from "@/lib/permissions";
import { getEntries, type CalendarEntry } from "@/lib/calendar";
import { addDays, formatDayLong, formatMonth, fromLocal, localDay, todayLocal, weekdayMon0 } from "@/lib/time";
import { EntryLine } from "@/components/calendar/entry-chip";
import { LiveRefresh } from "@/components/live-refresh";

export const metadata = { title: "Agenda" };

const WEEKDAYS = ["ma", "di", "wo", "do", "vr", "za", "zo"];

function shiftMonth(month: string, n: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

/** Dagen ("YYYY-MM-DD") waarop een afspraak valt. */
function daysOf(e: CalendarEntry) {
  const first = localDay(e.start);
  const last = localDay(new Date(e.end.getTime() - 1));
  const days: string[] = [];
  for (let d = first; d <= last && days.length < 62; d = addDays(d, 1)) days.push(d);
  return days;
}

export default async function AgendaPage({ searchParams }: { searchParams: Promise<{ maand?: string; dag?: string }> }) {
  const user = await requireAccess("calendar", "read");
  const canWrite = hasAccess(user.permissions, "calendar", "write");
  const params = await searchParams;
  const today = todayLocal();
  const selected = params.dag && /^\d{4}-\d{2}-\d{2}$/.test(params.dag) ? params.dag : today;
  const month = params.maand && /^\d{4}-\d{2}$/.test(params.maand) ? params.maand : selected.slice(0, 7);

  // Raster van maandag voor de 1ste tot zondag na de laatste dag van de maand.
  const firstOfMonth = `${month}-01`;
  const gridStart = addDays(firstOfMonth, -weekdayMon0(firstOfMonth));
  const lastOfMonth = addDays(`${shiftMonth(month, 1)}-01`, -1);
  const gridEnd = addDays(lastOfMonth, 6 - weekdayMon0(lastOfMonth));
  const days: string[] = [];
  for (let d = gridStart; d <= gridEnd; d = addDays(d, 1)) days.push(d);

  const entries = await getEntries(fromLocal(gridStart), fromLocal(addDays(gridEnd, 1)));
  const byDay = new Map<string, CalendarEntry[]>();
  for (const e of entries) for (const d of daysOf(e)) byDay.set(d, [...(byDay.get(d) ?? []), e]);

  // Lijst: geselecteerde dag en de 6 dagen erna.
  const listDays = Array.from({ length: 7 }, (_, i) => addDays(selected, i));
  const listEntries = await getEntries(fromLocal(selected), fromLocal(addDays(selected, 7)));
  const listByDay = new Map<string, CalendarEntry[]>();
  for (const e of listEntries)
    for (const d of daysOf(e)) if (listDays.includes(d)) listByDay.set(d, [...(listByDay.get(d) ?? []), e]);

  return (
    <div className="space-y-6">
      <LiveRefresh topics={["calendar"]} />
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-semibold">Agenda</h1>
        <Link href="/agenda/koppelingen" className="btn-secondary text-sm">
          🔗 Agenda&apos;s koppelen
        </Link>
        {canWrite && (
          <Link href={`/agenda/nieuw?dag=${selected}`} className="btn-primary">
            + Afspraak
          </Link>
        )}
      </div>

      <section className="card p-3 md:p-5">
        <div className="mb-3 flex items-center justify-between">
          <Link href={`/agenda?maand=${shiftMonth(month, -1)}&dag=${selected}`} className="btn-secondary px-3 py-1" aria-label="Vorige maand">
            ‹
          </Link>
          <div className="text-center">
            <div className="font-semibold first-letter:uppercase">{formatMonth(month)}</div>
            {month !== today.slice(0, 7) && (
              <Link href="/agenda" className="text-xs text-indigo-600">
                naar vandaag
              </Link>
            )}
          </div>
          <Link href={`/agenda?maand=${shiftMonth(month, 1)}&dag=${selected}`} className="btn-secondary px-3 py-1" aria-label="Volgende maand">
            ›
          </Link>
        </div>
        <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl bg-slate-200 text-sm">
          {WEEKDAYS.map((w) => (
            <div key={w} className="bg-slate-50 py-1 text-center text-xs font-medium uppercase text-slate-500">
              {w}
            </div>
          ))}
          {days.map((day) => {
            const list = byDay.get(day) ?? [];
            const inMonth = day.startsWith(month);
            return (
              <Link
                key={day}
                href={`/agenda?maand=${month}&dag=${day}`}
                className={`min-h-14 bg-white p-1 md:min-h-24 ${inMonth ? "" : "bg-slate-50 text-slate-400"} ${
                  day === selected ? "ring-2 ring-inset ring-indigo-500" : ""
                }`}
              >
                <div
                  className={`mb-1 flex h-6 w-6 items-center justify-center rounded-full text-xs ${
                    day === today ? "bg-indigo-600 font-semibold text-on-primary" : ""
                  }`}
                >
                  {Number(day.slice(8))}
                </div>
                {/* Telefoon: bolletjes. Groter scherm: titels. */}
                <div className="flex flex-wrap gap-0.5 md:hidden">
                  {list.slice(0, 4).map((e) => (
                    <span key={e.id} className="h-1.5 w-1.5 rounded-full" style={{ background: e.color }} />
                  ))}
                </div>
                <div className="hidden space-y-0.5 md:block">
                  {list.slice(0, 3).map((e) => (
                    <div key={e.id} className="truncate rounded px-1 text-xs text-snow" style={{ background: e.color }}>
                      {e.title}
                    </div>
                  ))}
                  {list.length > 3 && <div className="text-xs text-slate-500">+{list.length - 3} meer</div>}
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="space-y-4">
        {listDays.map((day) => {
          const list = listByDay.get(day) ?? [];
          if (!list.length && day !== selected) return null;
          return (
            <div key={day}>
              <h2 className="mb-2 text-sm font-semibold first-letter:uppercase text-slate-500">
                {day === today ? "Vandaag · " : ""}
                {formatDayLong(day)}
              </h2>
              {list.length ? (
                <div className="space-y-2">
                  {list.map((e) => (
                    <EntryLine key={e.id} entry={e} showLink={canWrite} />
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-400">Niets gepland.</p>
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
}
