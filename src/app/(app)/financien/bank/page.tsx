import Link from "next/link";
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { bankAccounts, bankConnections } from "@/db/schema";
import { requireAccess } from "@/lib/auth";
import { hasAccess } from "@/lib/permissions";
import { euro } from "@/lib/finance";
import { isConfigured } from "@/lib/enable-banking";
import { connectBank, removeConnection, syncBankNow } from "@/app/actions/bank";

export const metadata = { title: "Bankkoppeling" };

const fmt = new Intl.DateTimeFormat("nl-BE", { timeZone: "Europe/Brussels", dateStyle: "medium", timeStyle: "short" });
const fmtDay = new Intl.DateTimeFormat("nl-BE", { timeZone: "Europe/Brussels", dateStyle: "long" });

export default async function BankPage({ searchParams }: { searchParams: Promise<{ fout?: string; ok?: string }> }) {
  const user = await requireAccess("finance", "read");
  const canManage = hasAccess(user.permissions, "settings", "write");
  const p = await searchParams;
  const conns = await db.select().from(bankConnections).orderBy(asc(bankConnections.createdAt));
  const accounts = await db.select().from(bankAccounts).orderBy(asc(bankAccounts.name));
  const configured = isConfigured();
  // eslint-disable-next-line react-hooks/purity -- server component, renders per request
  const now = Date.now();
  const soon = (d: Date) => d.getTime() - now < 14 * 86_400_000;

  return (
    <div className="space-y-6">
      <Link href="/financien" className="text-sm text-indigo-600">
        ‹ Terug naar het overzicht
      </Link>
      <h1 className="text-2xl font-semibold">Bankkoppeling</h1>
      {p.ok && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">Bank gekoppeld. De verrichtingen van de laatste 90 dagen zijn opgehaald.</p>}
      {p.fout && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {p.fout === "niet-ingesteld" ? "Enable Banking is nog niet ingesteld in .env (zie hieronder)." : `Koppelen mislukt: ${p.fout}`}
        </p>
      )}

      {conns.map((c) => (
        <section key={c.id} className="card space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex-1">
              <div className="font-semibold">🏦 {c.aspspName}</div>
              <div className={`text-sm ${soon(c.validUntil) ? "text-amber-700" : "text-slate-500"}`}>
                Toestemming geldig tot {fmtDay.format(c.validUntil)}
                {soon(c.validUntil) && " · verbind binnenkort opnieuw"}
              </div>
              <div className={`text-xs ${c.lastError ? "text-red-600" : "text-slate-500"}`}>
                {c.lastError ? `Fout: ${c.lastError}` : c.lastSyncedAt ? `Laatst bijgewerkt ${fmt.format(c.lastSyncedAt)}` : "Nog niet bijgewerkt"}
              </div>
            </div>
            <form action={syncBankNow}>
              <input type="hidden" name="id" value={c.id} />
              <button className="btn-secondary text-sm">Nu bijwerken</button>
            </form>
            {canManage && (
              <form action={removeConnection}>
                <input type="hidden" name="id" value={c.id} />
                <button className="text-sm text-red-600 hover:underline">Ontkoppelen</button>
              </form>
            )}
          </div>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {accounts
              .filter((a) => a.connectionId === c.id)
              .map((a) => (
                <li key={a.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                  <span className="flex-1">{a.name}</span>
                  <span className="font-mono text-xs text-slate-500">{a.iban}</span>
                  {a.balanceCents !== null && <span className="tabular-nums font-medium">{euro(a.balanceCents)}</span>}
                </li>
              ))}
          </ul>
        </section>
      ))}

      {canManage && (
        <section className="card space-y-4">
          <h2 className="font-semibold">{conns.length ? "Opnieuw of extra bank verbinden" : "Bank automatisch koppelen"}</h2>
          <p className="text-sm text-slate-600">
            Via Enable Banking, een erkende Europese open-banking-dienst, haalt de app je verrichtingen automatisch op (4 keer per
            dag). De app kan alleen lezen, nooit betalen. Om de paar maanden vraagt de bank je om opnieuw te bevestigen met itsme.
          </p>
          {configured ? (
            <form action={connectBank}>
              <button className="btn-primary">Verbinden met {process.env.ENABLEBANKING_BANK ?? "BNP Paribas Fortis"}</button>
            </form>
          ) : (
            <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-700">
              <li>Maak een gratis account aan op enablebanking.com en open het Control Panel.</li>
              <li>
                Maak een nieuwe applicatie aan in de omgeving <strong>Production</strong>. Vul als redirect URL{" "}
                <code className="rounded bg-slate-100 px-1">{process.env.PUBLIC_URL ?? "http://localhost:4000"}/api/bank/callback</code> in.
                Bewaar het .pem-bestand dat je browser downloadt.
              </li>
              <li>Klik bij de applicatie op &quot;Activate by linking accounts&quot; en koppel je BNP-rekeningen met itsme.</li>
              <li>
                Hernoem het .pem-bestand naar <code className="rounded bg-slate-100 px-1">enablebanking.pem</code>, zet het in de map{" "}
                <code className="rounded bg-slate-100 px-1">secrets/</code> naast docker-compose.yml, maak het leesbaar met{" "}
                <code className="rounded bg-slate-100 px-1">chmod 644 secrets/enablebanking.pem</code> en
                vul in .env <code className="rounded bg-slate-100 px-1">ENABLEBANKING_APP_ID</code> in. Herstart met{" "}
                <code className="rounded bg-slate-100 px-1">docker compose up -d</code>.
              </li>
            </ol>
          )}
        </section>
      )}
    </div>
  );
}
