import Link from "next/link";
import { headers } from "next/headers";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { externalCalendars, users } from "@/db/schema";
import { requireAccess } from "@/lib/auth";
import { hasAccess } from "@/lib/permissions";
import { getPeople } from "@/lib/people";
import { ActionForm, Field } from "@/components/action-form";
import { CopyField } from "@/components/copy-field";
import {
  addExternalCalendar,
  createFeedToken,
  removeExternalCalendar,
  revokeFeedToken,
  syncCalendarNow,
} from "@/app/actions/calendar";

export const metadata = { title: "Agenda's koppelen" };

const fmt = new Intl.DateTimeFormat("nl-BE", { timeZone: "Europe/Brussels", dateStyle: "short", timeStyle: "short" });

export default async function LinksPage() {
  const me = await requireAccess("calendar", "read");
  const canManage = hasAccess(me.permissions, "settings", "write");
  const cals = await db
    .select({ cal: externalCalendars, owner: users.name })
    .from(externalCalendars)
    .leftJoin(users, eq(users.id, externalCalendars.ownerId))
    .orderBy(asc(externalCalendars.name));
  const [{ icalToken }] = await db.select({ icalToken: users.icalToken }).from(users).where(eq(users.id, me.id));
  const h = await headers();
  const base = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const feedUrl = icalToken ? `${base}/api/agenda/${icalToken}.ics` : null;

  return (
    <div className="space-y-6">
      <Link href="/agenda" className="text-sm text-indigo-600">
        ‹ Terug naar de agenda
      </Link>
      <h1 className="text-2xl font-semibold">Agenda&apos;s koppelen</h1>
      <p className="text-slate-600">Werkt met Google Agenda en Outlook / Office 365 (en elke andere agenda met een iCal-adres).</p>

      <section className="card space-y-4">
        <div>
          <h2 className="text-lg font-semibold">1. Google- of Outlook-agenda tonen in de gezinsagenda</h2>
          <p className="text-sm text-slate-600">
            De afspraken worden elk kwartier opgehaald en zijn hier alleen te lezen. Je wijzigt ze in Google of Outlook zelf.
          </p>
        </div>
        {cals.length > 0 && (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {cals.map(({ cal, owner }) => (
              <li key={cal.id} className="flex flex-wrap items-center gap-3 p-3">
                <span className="h-3 w-3 rounded-full" style={{ background: cal.color }} />
                <div className="min-w-0 flex-1">
                  <div className="font-medium">
                    {cal.name}
                    {owner && <span className="text-sm font-normal text-slate-500"> · {owner}</span>}
                  </div>
                  <div className={`text-xs ${cal.lastError ? "text-red-600" : "text-slate-500"}`}>
                    {cal.lastError
                      ? `Fout: ${cal.lastError}`
                      : cal.lastSyncedAt
                        ? `Bijgewerkt ${fmt.format(cal.lastSyncedAt)}`
                        : "Nog niet opgehaald"}
                  </div>
                </div>
                <form action={syncCalendarNow}>
                  <input type="hidden" name="id" value={cal.id} />
                  <button className="btn-secondary px-3 py-1 text-sm">Nu bijwerken</button>
                </form>
                {canManage && (
                  <form action={removeExternalCalendar}>
                    <input type="hidden" name="id" value={cal.id} />
                    <button className="px-2 text-sm text-red-600 hover:underline">Ontkoppelen</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
        {canManage ? (
          <>
            <details className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
              <summary className="cursor-pointer font-medium">Waar vind ik het iCal-adres in Google Agenda?</summary>
              <ol className="mt-2 list-decimal space-y-1 pl-5">
                <li>Open Google Agenda op een computer (calendar.google.com).</li>
                <li>Klik links bij &quot;Mijn agenda&apos;s&quot; op de drie puntjes naast de agenda en kies &quot;Instellingen en delen&quot;.</li>
                <li>Scrol naar &quot;Agenda integreren&quot; en kopieer het &quot;Geheime adres in iCal-indeling&quot;.</li>
              </ol>
            </details>
            <details className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
              <summary className="cursor-pointer font-medium">Waar vind ik het iCal-adres in Outlook / Office 365?</summary>
              <ol className="mt-2 list-decimal space-y-1 pl-5">
                <li>Open Outlook op het web (outlook.office.com of outlook.live.com) en ga naar de agenda.</li>
                <li>Klik op het tandwiel (Instellingen) → Agenda → Gedeelde agenda&apos;s.</li>
                <li>Kies bij &quot;Een agenda publiceren&quot; de agenda en &quot;Kan alle details weergeven&quot;, en klik op Publiceren.</li>
                <li>Kopieer de <strong>ICS</strong>-link (niet de HTML-link).</li>
              </ol>
              <p className="mt-2">
                Zie je &quot;Een agenda publiceren&quot; niet bij je werkaccount? Dan heeft je IT-beheerder dat uitgeschakeld. Vraag het hen, of
                laat het weten: dan bouwen we een koppeling via Microsoft-aanmelding.
              </p>
            </details>
            <p className="text-xs text-slate-500">Deel het iCal-adres met niemand anders: wie het heeft, kan je agenda lezen.</p>
            <ActionForm action={addExternalCalendar} submitLabel="Agenda koppelen" className="grid gap-4 md:grid-cols-2">
              <Field label="Naam">
                <input className="input" name="name" placeholder="Bv. Werk Guillaume (Outlook)" required />
              </Field>
              <Field label="Van wie is deze agenda?">
                <select className="input" name="ownerId" defaultValue={me.id}>
                  <option value="">Hele gezin</option>
                  {(await getPeople()).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Geheim iCal-adres">
                <input className="input" name="url" placeholder="https://calendar.google.com/… of https://outlook.office365.com/owa/calendar/…/calendar.ics" required />
              </Field>
              <Field label="Kleur">
                <input className="h-10 w-16 rounded border border-slate-300" name="color" type="color" defaultValue="#64748b" />
              </Field>
            </ActionForm>
          </>
        ) : (
          <p className="text-sm text-slate-500">Een ouder kan hier agenda&apos;s koppelen.</p>
        )}
      </section>

      <section className="card space-y-4">
        <div>
          <h2 className="text-lg font-semibold">2. De gezinsagenda tonen in je eigen Google- of Outlook-agenda</h2>
          <p className="text-sm text-slate-600">
            Met je persoonlijke adres zie je de gezinsafspraken ook in Google Agenda of Outlook op je telefoon. Google en
            Microsoft halen het adres zelf op, dus dit werkt pas als de app via internet bereikbaar is (op de homeserver),
            niet op localhost. Ze werken zo&apos;n agenda een paar keer per dag bij.
          </p>
        </div>
        {feedUrl ? (
          <>
            <CopyField value={feedUrl} />
            <div className="grid gap-4 text-sm text-slate-700 sm:grid-cols-2">
              <div>
                <div className="font-medium">Google Agenda</div>
                <ol className="list-decimal space-y-1 pl-5">
                  <li>Open Google Agenda op een computer.</li>
                  <li>Klik links naast &quot;Andere agenda&apos;s&quot; op + en kies &quot;Via URL&quot;.</li>
                  <li>Plak het adres en klik op &quot;Agenda toevoegen&quot;.</li>
                </ol>
              </div>
              <div>
                <div className="font-medium">Outlook / Office 365</div>
                <ol className="list-decimal space-y-1 pl-5">
                  <li>Open de agenda in Outlook op het web.</li>
                  <li>Klik op &quot;Agenda toevoegen&quot; → &quot;Abonneren via internet&quot;.</li>
                  <li>Plak het adres, geef het een naam en klik op Importeren.</li>
                </ol>
              </div>
            </div>
            <form action={revokeFeedToken}>
              <button className="text-sm text-red-600 hover:underline">Adres intrekken</button>
            </form>
          </>
        ) : (
          <form action={createFeedToken}>
            <button className="btn-primary">Persoonlijk adres maken</button>
          </form>
        )}
      </section>
    </div>
  );
}
