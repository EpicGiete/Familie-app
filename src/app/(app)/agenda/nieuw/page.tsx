import Link from "next/link";
import { requireAccess } from "@/lib/auth";
import { getPeople } from "@/lib/people";
import { todayLocal } from "@/lib/time";
import { EventForm } from "@/components/calendar/event-form";

export const metadata = { title: "Nieuwe afspraak" };

export default async function NewEventPage({ searchParams }: { searchParams: Promise<{ dag?: string }> }) {
  await requireAccess("calendar", "write");
  const { dag } = await searchParams;
  const day = dag && /^\d{4}-\d{2}-\d{2}$/.test(dag) ? dag : todayLocal();
  return (
    <div className="space-y-4">
      <Link href={`/agenda?dag=${day}`} className="text-sm text-indigo-600">
        ‹ Terug naar de agenda
      </Link>
      <h1 className="text-2xl font-semibold">Nieuwe afspraak</h1>
      <EventForm
        people={await getPeople()}
        values={{
          title: "",
          allDay: false,
          startDate: day,
          startTime: "09:00",
          endDate: day,
          endTime: "10:00",
          location: "",
          notes: "",
          memberIds: [],
        }}
      />
    </div>
  );
}
