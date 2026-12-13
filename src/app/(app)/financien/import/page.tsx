import Link from "next/link";
import { requireAccess } from "@/lib/auth";
import { recentAccounts } from "@/lib/finance";
import { ActionForm, Field } from "@/components/action-form";
import { importCsv, renameAccount } from "@/app/actions/finance";

export const metadata = { title: "Bankafschrift importeren" };

export default async function ImportPage() {
  await requireAccess("finance", "write");
  const accounts = await recentAccounts();
  return (
    <div className="space-y-6">
      <Link href="/financien" className="text-sm text-indigo-600">
        ‹ Terug naar het overzicht
      </Link>
      <h1 className="text-2xl font-semibold">Bankafschrift importeren</h1>
      <section className="card space-y-4">
        <details className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700" open={accounts.length === 0}>
          <summary className="cursor-pointer font-medium">Zo download je een CSV uit Easy Banking Web (BNP Paribas Fortis)</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>Meld je aan op Easy Banking Web op een computer.</li>
            <li>Open de rekening en ga naar de lijst met verrichtingen.</li>
            <li>Kies de periode en klik op het download-icoon boven de lijst. Kies CSV.</li>
            <li>Upload dat bestand hieronder. Je mag gerust overlappende periodes importeren: dubbele verrichtingen worden overgeslagen.</li>
          </ol>
        </details>
        <ActionForm action={importCsv} submitLabel="Importeren">
          <Field label="CSV-bestand">
            <input className="input" type="file" name="file" accept=".csv,text/csv" required />
          </Field>
          {accounts.length > 0 && (
            <Field label="Rekening (alleen nodig als het bestand geen rekeningnummer bevat)">
              <select className="input" name="accountId" defaultValue="">
                <option value="">Automatisch herkennen</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </ActionForm>
      </section>
      {accounts.length > 0 && (
        <section className="card space-y-3">
          <h2 className="font-semibold">Rekeningen</h2>
          {accounts.map((a) => (
            <form key={a.id} action={renameAccount} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="id" value={a.id} />
              <input className="input flex-1" name="name" defaultValue={a.name} />
              <span className="font-mono text-xs text-slate-500">{a.iban}</span>
              <button className="btn-secondary text-sm">Naam opslaan</button>
            </form>
          ))}
        </section>
      )}
    </div>
  );
}
