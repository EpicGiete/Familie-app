"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import * as z from "zod";
import { db } from "@/db";
import { eventMembers, events, externalCalendars, users } from "@/db/schema";
import { requireAccess, requireUser } from "@/lib/auth";
import { normalizeUrl, syncExternalCalendar } from "@/lib/calendar";
import { notifyChange } from "@/lib/live";
import { addDays, fromLocal, localDay } from "@/lib/time";
import type { FormState } from "@/lib/validation";

async function changed() {
  revalidatePath("/agenda", "layout");
  revalidatePath("/");
  await notifyChange("calendar");
}

const EventSchema = z.object({
  title: z.string().trim().min(1, { error: "Geef de afspraak een titel." }).max(200),
  allDay: z.boolean(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Kies een begindatum." }),
  startTime: z.string().optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Kies een einddatum." }),
  endTime: z.string().optional(),
  location: z.string().trim().max(200).optional(),
  notes: z.string().trim().max(2000).optional(),
});

export async function saveEvent(_: FormState, formData: FormData): Promise<FormState> {
  const me = await requireAccess("calendar", "write");
  const id = formData.get("id") ? z.uuid().parse(formData.get("id")) : null;
  const parsed = EventSchema.safeParse({
    title: formData.get("title"),
    allDay: formData.get("allDay") === "on",
    startDate: formData.get("startDate"),
    startTime: formData.get("startTime") || undefined,
    endDate: formData.get("endDate") || formData.get("startDate"),
    endTime: formData.get("endTime") || undefined,
    location: formData.get("location") || undefined,
    notes: formData.get("notes") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;

  let startAt: Date;
  let endAt: Date;
  if (d.allDay) {
    startAt = fromLocal(d.startDate);
    endAt = fromLocal(addDays(d.endDate < d.startDate ? d.startDate : d.endDate, 1));
  } else {
    if (!d.startTime) return { error: "Kies een beginuur of vink 'Hele dag' aan." };
    startAt = fromLocal(`${d.startDate}T${d.startTime}`);
    endAt = d.endTime ? fromLocal(`${d.endDate}T${d.endTime}`) : new Date(startAt.getTime() + 60 * 60 * 1000);
    if (endAt <= startAt) return { error: "Het einde moet na het begin liggen." };
  }

  const memberIds = formData.getAll("members").map((m) => z.uuid().parse(m));
  const values = {
    title: d.title,
    allDay: d.allDay,
    startAt,
    endAt,
    location: d.location ?? null,
    notes: d.notes ?? null,
    updatedAt: new Date(),
  };
  await db.transaction(async (tx) => {
    let eventId = id;
    if (eventId) {
      await tx.update(events).set(values).where(eq(events.id, eventId));
      await tx.delete(eventMembers).where(eq(eventMembers.eventId, eventId));
    } else {
      const [row] = await tx.insert(events).values({ ...values, createdBy: me.id }).returning({ id: events.id });
      eventId = row.id;
    }
    if (memberIds.length) await tx.insert(eventMembers).values(memberIds.map((userId) => ({ eventId: eventId!, userId })));
  });
  await changed();
  redirect(`/agenda?dag=${localDay(startAt)}`);
}

export async function deleteEvent(formData: FormData) {
  await requireAccess("calendar", "write");
  const id = z.uuid().parse(formData.get("id"));
  const [ev] = await db.select({ startAt: events.startAt }).from(events).where(eq(events.id, id));
  await db.delete(events).where(eq(events.id, id));
  await changed();
  redirect(ev ? `/agenda?dag=${localDay(ev.startAt)}` : "/agenda");
}

// ---------- Koppelingen ----------

const CalendarSchema = z.object({
  name: z.string().trim().min(1, { error: "Geef de agenda een naam." }).max(80),
  url: z
    .string()
    .trim()
    .transform(normalizeUrl)
    .pipe(z.url({ protocol: /^https?$/, error: "Plak een geldig iCal-adres (begint met https:// of webcal://)." })),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  ownerId: z.union([z.uuid(), z.literal("")]),
});

export async function addExternalCalendar(_: FormState, formData: FormData): Promise<FormState> {
  await requireAccess("settings", "write");
  const parsed = CalendarSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const [cal] = await db
    .insert(externalCalendars)
    .values({ ...parsed.data, ownerId: parsed.data.ownerId || null })
    .returning({ id: externalCalendars.id });
  const result = await syncExternalCalendar(cal.id);
  await changed();
  revalidatePath("/agenda/koppelingen");
  if (result?.error) return { error: `Toegevoegd, maar ophalen lukte niet: ${result.error}` };
  return { ok: `Agenda gekoppeld, ${result?.count ?? 0} afspraken opgehaald.` };
}

export async function removeExternalCalendar(formData: FormData) {
  await requireAccess("settings", "write");
  await db.delete(externalCalendars).where(eq(externalCalendars.id, z.uuid().parse(formData.get("id"))));
  await changed();
  revalidatePath("/agenda/koppelingen");
}

export async function syncCalendarNow(formData: FormData) {
  await requireAccess("calendar", "read");
  await syncExternalCalendar(z.uuid().parse(formData.get("id")));
  await changed();
  revalidatePath("/agenda/koppelingen");
}

/** Persoonlijk geheim adres om de gezinsagenda in Google Agenda te tonen. */
export async function createFeedToken() {
  const me = await requireAccess("calendar", "read");
  await db
    .update(users)
    .set({ icalToken: randomBytes(24).toString("base64url") })
    .where(eq(users.id, me.id));
  revalidatePath("/agenda/koppelingen");
}

export async function revokeFeedToken() {
  const me = await requireUser();
  await db.update(users).set({ icalToken: null }).where(eq(users.id, me.id));
  revalidatePath("/agenda/koppelingen");
}
