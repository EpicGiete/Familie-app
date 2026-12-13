import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { hasAccess } from "@/lib/permissions";
import { getLocation, getThemePrefs } from "@/lib/appearance";
import { sunToday } from "@/lib/themes";
import { ThemeForm } from "@/components/settings/theme-form";

export const metadata = { title: "Weergave" };

const clock = (ms: number | null) =>
  ms === null ? "–" : new Date(ms).toLocaleTimeString("nl-BE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Brussels" });

export default async function AppearancePage({ searchParams }: { searchParams: Promise<{ gebruiker?: string }> }) {
  const me = await requireUser();
  const canManage = hasAccess(me.permissions, "settings", "write");
  const params = await searchParams;

  const people = canManage
    ? await db.select({ id: users.id, name: users.name }).from(users).where(eq(users.active, true)).orderBy(asc(users.name))
    : [];
  const target = (canManage && people.find((p) => p.id === params.gebruiker)) || { id: me.id, name: me.name };
  const prefs = await getThemePrefs(target.id);
  const location = await getLocation();
  const sun = sunToday(location);
  const sunInfo = `Vandaag: licht vanaf ${clock(sun.rise)}, donker vanaf ${clock(sun.set)}.`;

  return (
    <div className="space-y-6">
      <Link href="/instellingen" className="text-sm text-indigo-600">
        ‹ Instellingen
      </Link>
      <div>
        <h1 className="text-2xl font-semibold">Weergave</h1>
        <p className="text-slate-500">
          Kies per account hoe de app eruitziet. Het thema hoort bij de login, dus het volgt je op elk toestel waarop je aangemeld bent.
        </p>
      </div>

      {canManage && people.length > 1 && (
        <nav aria-label="Account kiezen" className="flex flex-wrap gap-2">
          {people.map((p) => (
            <Link
              key={p.id}
              href={p.id === me.id ? "/instellingen/weergave" : `/instellingen/weergave?gebruiker=${p.id}`}
              aria-current={p.id === target.id ? "page" : undefined}
              className={`rounded-full px-4 py-2 text-sm ${
                p.id === target.id ? "bg-indigo-600 text-on-primary" : "border border-slate-200 bg-white text-slate-700 hover:border-indigo-300"
              }`}
            >
              {p.id === me.id ? `${p.name} (ik)` : p.name}
            </Link>
          ))}
        </nav>
      )}

      <section className="card">
        <h2 className="mb-4 text-lg font-semibold">{target.id === me.id ? "Mijn thema" : `Thema van ${target.name}`}</h2>
        {/* key: bij wisselen van account opnieuw beginnen met diens keuzes */}
        <ThemeForm key={target.id} userId={target.id} initial={prefs} sunInfo={sunInfo} />
      </section>

      <p className="text-sm text-slate-500">
        Zonsopgang en zonsondergang worden berekend met de coördinaten van het huis
        {canManage ? (
          <>
            {" "}
            uit{" "}
            <Link href="/instellingen/huis" className="text-indigo-600 underline">
              Huis en muurscherm
            </Link>
          </>
        ) : null}
        . {sunInfo}
      </p>
    </div>
  );
}
