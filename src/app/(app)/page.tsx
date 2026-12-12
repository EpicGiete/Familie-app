import Link from "next/link";
import { count, eq } from "drizzle-orm";
import { db } from "@/db";
import { shoppingItems } from "@/db/schema";
import { getEntries } from "@/lib/calendar";
import { addDays, fromLocal, todayLocal } from "@/lib/time";
import { EntryLine } from "@/components/calendar/entry-chip";
import { LiveRefresh } from "@/components/live-refresh";
import { requireUser } from "@/lib/auth";
import { hasAccess } from "@/lib/permissions";
import { MODULES, roleLabel } from "@/lib/modules";

export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const user = await requireUser();
  const params = await searchParams;
  const modules = MODULES.filter((m) => m.id !== "settings" && hasAccess(user.permissions, m.id, "read"));
  const hour = Number(new Intl.DateTimeFormat("nl-BE", { hour: "numeric", timeZone: "Europe/Brussels" }).format(new Date()));
  const greeting = hour < 12 ? "Goeiemorgen" : hour < 18 ? "Goeiemiddag" : "Goeieavond";
  const today = todayLocal();
  const showCalendar = hasAccess(user.permissions, "calendar", "read");
  const todayEntries = showCalendar ? await getEntries(fromLocal(today), fromLocal(addDays(today, 1))) : [];
  const showShopping = hasAccess(user.permissions, "shopping", "read");
  const [{ open }] = showShopping
    ? await db.select({ open: count() }).from(shoppingItems).where(eq(shoppingItems.checked, false))
    : [{ open: 0 }];
  return (
    <div className="space-y-6">
      <LiveRefresh topics={["calendar", "shopping"]} />
      <div>
        <h1 className="text-2xl font-semibold">
          {greeting}, {user.name}
        </h1>
        <p className="text-slate-500">Aangemeld als {roleLabel(user.role).toLowerCase()}</p>
      </div>
      {params["geen-toegang"] !== undefined && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Je hebt geen toegang tot dat onderdeel. Vraag het aan een ouder.
        </p>
      )}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {modules.map((m) => (
          <Link key={m.id} href={m.href} className="card flex flex-col items-start gap-2 hover:border-indigo-300">
            <span className="text-3xl">{m.icon}</span>
            <span className="font-medium">{m.label}</span>
            {m.id === "calendar" && (
              <span className="text-sm text-slate-500">
                {todayEntries.length ? `${todayEntries.length} vandaag` : "Niets vandaag"}
              </span>
            )}
            {m.id === "shopping" && (
              <span className="text-sm text-slate-500">{open ? `${open} op de lijst` : "Lijst is leeg"}</span>
            )}
          </Link>
        ))}
      </div>
      {showCalendar && todayEntries.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Vandaag</h2>
          <div className="space-y-2">
            {todayEntries.map((e) => (
              <EntryLine key={e.id} entry={e} showLink={hasAccess(user.permissions, "calendar", "write")} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
