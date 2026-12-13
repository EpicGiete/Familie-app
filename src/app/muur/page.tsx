// Muurscherm: volledig scherm, zonder menu. Toont wat het gezin vandaag nodig heeft.
export const dynamic = "force-dynamic";

import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { shoppingItems, stores } from "@/db/schema";
import { LiveRefresh } from "@/components/live-refresh";
import { WallClock, WallControls } from "@/components/wall/wall-clock";
import { WallHome } from "@/components/wall/wall-home";
import { getEntries, type CalendarEntry } from "@/lib/calendar";
import { requireUser } from "@/lib/auth";
import { getHomeState } from "@/lib/home";
import { hasAccess } from "@/lib/permissions";
import { addDays, formatTime, fromLocal, todayLocal } from "@/lib/time";
import { getWeather, weatherInfo } from "@/lib/weather";

export const metadata = { title: "Muurscherm" };

const dayName = (day: string) =>
  new Intl.DateTimeFormat("nl-BE", { weekday: "short", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));

function Agenda({ title, entries }: { title: string; entries: CalendarEntry[] }) {
  return (
    <div>
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-slate-400">{title}</h2>
      {entries.length === 0 ? (
        <p className="text-lg text-slate-500">Niets gepland</p>
      ) : (
        <ul className="space-y-2">
          {entries.map((e) => (
            <li key={e.id} className="flex items-start gap-3 rounded-xl bg-slate-800/70 px-4 py-3">
              <span className="mt-2 h-3 w-3 shrink-0 rounded-full" style={{ background: e.members[0]?.color ?? e.color }} />
              <div className="min-w-0">
                <div className="truncate text-xl font-medium">{e.title}</div>
                <div className="text-slate-400">
                  {e.allDay ? "Hele dag" : `${formatTime(e.start)} – ${formatTime(e.end)}`}
                  {e.members.length > 0 && ` · ${e.members.map((m) => m.name).join(", ")}`}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default async function WallPage() {
  const user = await requireUser();
  const can = (m: "calendar" | "shopping" | "home") => hasAccess(user.permissions, m, "read");
  const today = todayLocal();
  const tomorrow = addDays(today, 1);

  const [entries, items, home, weather] = await Promise.all([
    can("calendar") ? getEntries(fromLocal(today), fromLocal(addDays(today, 2))) : Promise.resolve([]),
    can("shopping")
      ? db
          .select({ id: shoppingItems.id, name: shoppingItems.name, quantity: shoppingItems.quantity, store: stores.name })
          .from(shoppingItems)
          .leftJoin(stores, eq(stores.id, shoppingItems.storeId))
          .where(eq(shoppingItems.checked, false))
          .orderBy(asc(shoppingItems.category), asc(shoppingItems.name))
      : Promise.resolve([]),
    can("home") ? getHomeState() : Promise.resolve(null),
    getWeather(),
  ]);
  const startTomorrow = fromLocal(tomorrow);
  const todayEntries = entries.filter((e) => e.start < startTomorrow);
  const tomorrowEntries = entries.filter((e) => e.end > startTomorrow && !(e.allDay && e.end <= startTomorrow));
  const MAX_ITEMS = 16;

  return (
    <div className="min-h-dvh bg-slate-900 p-6 text-white lg:p-8">
      <LiveRefresh topics={["calendar", "shopping"]} />
      <div className="mx-auto grid max-w-[1800px] gap-6 lg:grid-cols-[1.1fr_1fr_1.2fr]">
        <div className="space-y-6">
          <div className="flex items-start justify-between gap-4">
            <WallClock />
            {weather && (
              <div className="text-right">
                <div className="text-5xl">
                  {weatherInfo(weather.now.code).icon} <span className="font-light tabular-nums">{weather.now.temp}°</span>
                </div>
                <div className="text-slate-400">
                  {weather.place ? `${weather.place} · ` : ""}
                  {weatherInfo(weather.now.code).label}
                </div>
                <div className="mt-2 flex justify-end gap-4 text-sm text-slate-300">
                  {weather.days.map((d, i) => (
                    <div key={d.date} className="text-center">
                      <div className="text-slate-400">{i === 0 ? "Vandaag" : dayName(d.date)}</div>
                      <div className="text-xl">{weatherInfo(d.code).icon}</div>
                      <div className="tabular-nums">
                        {d.max}° / {d.min}°
                      </div>
                      {d.rain >= 30 && <div className="text-sky-300">💧 {d.rain}%</div>}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          {can("calendar") && (
            <>
              <Agenda title="Vandaag" entries={todayEntries} />
              <Agenda title="Morgen" entries={tomorrowEntries} />
            </>
          )}
        </div>

        {can("shopping") && (
          <div>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-slate-400">Boodschappen ({items.length})</h2>
            {items.length === 0 ? (
              <p className="text-lg text-slate-500">De lijst is leeg 🎉</p>
            ) : (
              <ul className="space-y-1.5">
                {items.slice(0, MAX_ITEMS).map((i) => (
                  <li key={i.id} className="flex items-baseline justify-between gap-3 rounded-lg bg-slate-800/70 px-4 py-2 text-xl">
                    <span className="truncate">
                      {i.name}
                      {i.quantity && <span className="text-slate-400"> · {i.quantity}</span>}
                    </span>
                    {i.store && <span className="shrink-0 text-sm text-slate-400">{i.store}</span>}
                  </li>
                ))}
                {items.length > MAX_ITEMS && <li className="px-4 text-slate-400">+ {items.length - MAX_ITEMS} meer</li>}
              </ul>
            )}
          </div>
        )}

        <div className="space-y-4">
          {home && <WallHome initial={home} canWrite={hasAccess(user.permissions, "home", "write")} />}
          <div className="flex justify-end gap-2 pt-2">
            <WallControls />
            <Link href="/" className="rounded-full border border-slate-600 px-3 py-1 text-sm text-slate-300 hover:bg-slate-800">
              Naar de app
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
