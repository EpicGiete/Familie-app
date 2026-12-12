import "server-only";
import ical from "node-ical";
import { and, asc, eq, gt, inArray, lt } from "drizzle-orm";
import { db } from "@/db";
import { eventMembers, events, externalCalendars, externalEvents, users } from "@/db/schema";
import { addDays, fromLocal } from "./time";

export type Member = { id: string; name: string; color: string };

export type CalendarEntry = {
  id: string;
  kind: "event" | "external";
  title: string;
  start: Date;
  end: Date;
  allDay: boolean;
  location: string | null;
  notes: string | null;
  members: Member[];
  color: string;
  source: string | null;
};

export const FAMILY_COLOR = "#4f46e5";

/** Alle afspraken (eigen en uit gekoppelde agenda's) die overlappen met [from, to). */
export async function getEntries(from: Date, to: Date): Promise<CalendarEntry[]> {
  const own = await db
    .select()
    .from(events)
    .where(and(lt(events.startAt, to), gt(events.endAt, from)))
    .orderBy(asc(events.startAt));
  const memberRows = own.length
    ? await db
        .select({ eventId: eventMembers.eventId, id: users.id, name: users.name, color: users.color })
        .from(eventMembers)
        .innerJoin(users, eq(users.id, eventMembers.userId))
        .where(
          inArray(
            eventMembers.eventId,
            own.map((e) => e.id),
          ),
        )
    : [];
  const external = await db
    .select({ ev: externalEvents, cal: externalCalendars, owner: users })
    .from(externalEvents)
    .innerJoin(externalCalendars, eq(externalCalendars.id, externalEvents.calendarId))
    .leftJoin(users, eq(users.id, externalCalendars.ownerId))
    .where(and(lt(externalEvents.startAt, to), gt(externalEvents.endAt, from)));

  const entries: CalendarEntry[] = [
    ...own.map((e) => {
      const members = memberRows.filter((m) => m.eventId === e.id).map(({ id, name, color }) => ({ id, name, color }));
      return {
        id: e.id,
        kind: "event" as const,
        title: e.title,
        start: e.startAt,
        end: e.endAt,
        allDay: e.allDay,
        location: e.location,
        notes: e.notes,
        members,
        color: members.length === 1 ? members[0].color : FAMILY_COLOR,
        source: null,
      };
    }),
    ...external.map(({ ev, cal, owner }) => ({
      id: ev.id,
      kind: "external" as const,
      title: ev.title,
      start: ev.startAt,
      end: ev.endAt,
      allDay: ev.allDay,
      location: ev.location,
      notes: null,
      members: owner ? [{ id: owner.id, name: owner.name, color: owner.color }] : [],
      color: cal.color,
      source: cal.name,
    })),
  ];
  return entries.sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.getTime() - b.start.getTime());
}

// ---------- Externe agenda's (iCal) ----------

const text = (v: unknown): string => {
  if (typeof v === "string") return v;
  if (v && typeof v === "object" && "val" in v) return String((v as { val: unknown }).val);
  return "";
};

/** Dag ("YYYY-MM-DD") van een hele-dag-waarde uit een iCal-bestand. */
function icalDay(d: Date & { tz?: string }) {
  if (d.tz) {
    return new Intl.DateTimeFormat("en-CA", { timeZone: d.tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function normalizeUrl(url: string) {
  return url.trim().replace(/^webcal:\/\//i, "https://");
}

export async function syncExternalCalendar(id: string) {
  const [cal] = await db.select().from(externalCalendars).where(eq(externalCalendars.id, id));
  if (!cal) return;
  try {
    const res = await fetch(normalizeUrl(cal.url), { signal: AbortSignal.timeout(20_000), cache: "no-store" });
    if (!res.ok) throw new Error(`De agenda antwoordde met status ${res.status}`);
    const body = await res.text();
    if (!body.includes("BEGIN:VCALENDAR")) throw new Error("Dit adres geeft geen iCal-agenda terug");
    const parsed = await ical.async.parseICS(body);

    const from = new Date(Date.now() - 60 * 86_400_000);
    const to = new Date(Date.now() + 400 * 86_400_000);
    const rows: (typeof externalEvents.$inferInsert)[] = [];
    for (const comp of Object.values(parsed)) {
      if (!comp || comp.type !== "VEVENT" || !comp.start) continue;
      if ((comp as { status?: string }).status === "CANCELLED") continue;
      let instances;
      try {
        instances = ical.expandRecurringEvent(comp, { from, to, expandOngoing: true });
      } catch {
        continue;
      }
      for (const inst of instances) {
        const ev = inst.event;
        let start: Date = inst.start;
        let end: Date = inst.end ?? inst.start;
        if (inst.isFullDay) {
          const startDay = icalDay(inst.start);
          const endDay = inst.end ? icalDay(inst.end) : addDays(startDay, 1);
          start = fromLocal(startDay);
          end = fromLocal(endDay > startDay ? endDay : addDays(startDay, 1));
        }
        rows.push({
          calendarId: cal.id,
          uid: `${ev.uid}:${start.toISOString()}`,
          title: text(inst.summary) || text(ev.summary) || "(zonder titel)",
          startAt: start,
          endAt: end > start ? end : new Date(start.getTime() + 60 * 60 * 1000),
          allDay: inst.isFullDay,
          location: text(ev.location) || null,
        });
      }
    }
    await db.transaction(async (tx) => {
      await tx.delete(externalEvents).where(eq(externalEvents.calendarId, cal.id));
      for (let i = 0; i < rows.length; i += 500) await tx.insert(externalEvents).values(rows.slice(i, i + 500));
      await tx
        .update(externalCalendars)
        .set({ lastSyncedAt: new Date(), lastError: null })
        .where(eq(externalCalendars.id, cal.id));
    });
    return { count: rows.length };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await db
      .update(externalCalendars)
      .set({ lastSyncedAt: new Date(), lastError: message })
      .where(eq(externalCalendars.id, cal.id));
    return { error: message };
  }
}

export async function syncAllExternalCalendars() {
  const cals = await db.select({ id: externalCalendars.id }).from(externalCalendars);
  for (const c of cals) await syncExternalCalendar(c.id);
}
