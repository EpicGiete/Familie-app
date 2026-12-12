import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getEntries } from "@/lib/calendar";
import { getPermissionsForRole, hasAccess } from "@/lib/permissions";

export const dynamic = "force-dynamic";

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const dateOnly = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels", year: "numeric", month: "2-digit", day: "2-digit" })
    .format(d)
    .replace(/-/g, "");

// Regels in een iCal-bestand mogen max. 75 bytes zijn; langere regels worden gevouwen.
function fold(line: string) {
  const out: string[] = [];
  let rest = line;
  while (Buffer.byteLength(rest) > 75) {
    let cut = 74;
    while (Buffer.byteLength(rest.slice(0, cut)) > 74) cut--;
    out.push(rest.slice(0, cut));
    rest = " " + rest.slice(cut);
  }
  out.push(rest);
  return out.join("\r\n");
}

/** Gezinsagenda als iCal-feed, om op te abonneren vanuit Google Agenda. */
export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const name = token.replace(/\.ics$/, "");
  const [user] = await db
    .select()
    .from(users)
    .where(and(eq(users.icalToken, name), eq(users.active, true)));
  if (!user || !hasAccess(await getPermissionsForRole(user.role), "calendar", "read")) {
    return new Response("Niet gevonden", { status: 404 });
  }
  const from = new Date(Date.now() - 90 * 86_400_000);
  const to = new Date(Date.now() + 400 * 86_400_000);
  // Alleen eigen afspraken: wat uit Google komt, sturen we niet terug naar Google.
  const entries = (await getEntries(from, to)).filter((e) => e.kind === "event");
  const now = stamp(new Date());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Familie//Gezinsagenda//NL",
    "CALSCALE:GREGORIAN",
    "X-WR-CALNAME:Gezinsagenda",
    "X-WR-TIMEZONE:Europe/Brussels",
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
  ];
  for (const e of entries) {
    const who = e.members.length ? e.members.map((m) => m.name).join(", ") : "Hele gezin";
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.id}@familie`,
      `DTSTAMP:${now}`,
      e.allDay ? `DTSTART;VALUE=DATE:${dateOnly(e.start)}` : `DTSTART:${stamp(e.start)}`,
      e.allDay ? `DTEND;VALUE=DATE:${dateOnly(e.end)}` : `DTEND:${stamp(e.end)}`,
      `SUMMARY:${esc(e.title)}`,
      `DESCRIPTION:${esc([`Voor: ${who}`, e.notes ?? ""].filter(Boolean).join("\n"))}`,
      ...(e.location ? [`LOCATION:${esc(e.location)}`] : []),
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return new Response(lines.map(fold).join("\r\n") + "\r\n", {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "no-store" },
  });
}
