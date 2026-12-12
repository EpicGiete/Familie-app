import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import * as z from "zod";
import { db } from "@/db";
import { eventMembers, events } from "@/db/schema";
import { deleteEvent } from "@/app/actions/calendar";
import { requireAccess } from "@/lib/auth";
import { getPeople } from "@/lib/people";
import { addDays, localDay, toLocalInput } from "@/lib/time";
import { EventForm } from "@/components/calendar/event-form";

export const metadata = { title: "Afspraak bewerken" };

export default async function EditEventPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAccess("calendar", "write");
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const [ev] = await db.select().from(events).where(eq(events.id, id.data));
  if (!ev) notFound();
  const members = await db.select().from(eventMembers).where(eq(eventMembers.eventId, ev.id));
  const start = toLocalInput(ev.startAt);
  const end = toLocalInput(ev.endAt);
  return (
    <div className="space-y-4">
      <Link href={`/agenda?dag=${localDay(ev.startAt)}`} className="text-sm text-indigo-600">
        ‹ Terug naar de agenda
      </Link>
      <h1 className="text-2xl font-semibold">Afspraak bewerken</h1>
      <EventForm
        people={await getPeople()}
        values={{
          id: ev.id,
          title: ev.title,
          allDay: ev.allDay,
          startDate: start.slice(0, 10),
          startTime: ev.allDay ? "09:00" : start.slice(11),
          endDate: ev.allDay ? addDays(localDay(ev.endAt), -1) : end.slice(0, 10),
          endTime: ev.allDay ? "10:00" : end.slice(11),
          location: ev.location ?? "",
          notes: ev.notes ?? "",
          memberIds: members.map((m) => m.userId),
        }}
      />
      <form action={deleteEvent}>
        <input type="hidden" name="id" value={ev.id} />
        <button className="text-sm text-red-600 hover:underline">Afspraak verwijderen</button>
      </form>
    </div>
  );
}
