import Link from "next/link";
import { requireAccess } from "@/lib/auth";
import { hasAccess } from "@/lib/permissions";
import { euro } from "@/lib/finance";
import { monthSummary, shiftMonth } from "@/lib/finance-report";
import { formatMonth, todayLocal } from "@/lib/time";
import { Bars } from "@/components/finance/bars";
import { TransactionList } from "@/components/finance/transaction-list";
import { getTransactionRows, getCategoryOptions } from "@/lib/finance-queries";

export const metadata = { title: "Financiën" };

export default async function FinancePage({ searchParams }: { searchParams: Promise<{ maand?: string }> }) {
  const user = await requireAccess("finance", "read");
  const canWrite = hasAccess(user.permissions, "finance", "write");
  const { maand } = await searchParams;
  const current = todayLocal().slice(0, 7);
  const month = maand && /^\d{4}-\d{2}$/.test(maand) ? maand : current;
  const s = await monthSummary(month);
  const recent = await getTransactionRows({ month, limit: 8 });
  const balance = s.income - s.expenses;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-semibold">Financiën</h1>
        <Link href="/financien/bank" className="btn-secondary text-sm">
          🏦 Bankkoppeling
        </Link>
        <Link href="/financien/kasticketten" className="btn-secondary text-sm">
          🧾 Kasticketten
        </Link>
        {canWrite && (
          <Link href="/financien/import" className="btn-primary">
            Bankafschrift importeren
          </Link>
        )}
      </div>

      <div className="flex items-center justify-between">
        <Link href={`/financien?maand=${shiftMonth(month, -1)}`} className="btn-secondary px-3 py-1" aria-label="Vorige maand">
          ‹
        </Link>
        <div className="font-semibold first-letter:uppercase">{formatMonth(month)}</div>
        <Link
          href={`/financien?maand=${shiftMonth(month, 1)}`}
          className={`btn-secondary px-3 py-1 ${month >= current ? "pointer-events-none opacity-30" : ""}`}
          aria-label="Volgende maand"
        >
          ›
        </Link>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="card p-4">
          <div className="text-xs text-slate-500">Inkomsten</div>
          <div className="mt-1 text-lg font-semibold tabular-nums text-green-700 md:text-2xl">{euro(s.income)}</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-slate-500">Uitgaven</div>
          <div className="mt-1 text-lg font-semibold tabular-nums text-red-700 md:text-2xl">{euro(s.expenses)}</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-slate-500">Saldo</div>
          <div className={`mt-1 text-lg font-semibold tabular-nums md:text-2xl ${balance >= 0 ? "text-green-700" : "text-red-700"}`}>
            {euro(balance, { sign: true })}
          </div>
        </div>
      </div>

      {s.uncategorized > 0 && canWrite && (
        <Link href={`/financien/verrichtingen?maand=${month}&categorie=none`} className="block rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {s.uncategorized} verrichtingen zijn nog niet ingedeeld. Deel ze in, dan onthoudt de app het voor de volgende keer. ›
        </Link>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <section className="card">
          <h2 className="mb-4 font-semibold">Uitgaven per categorie</h2>
          <Bars slices={s.byCategory} total={s.expenses} color="var(--color-indigo-600)" format={(c) => euro(c)} />
        </section>
        <section className="card">
          <h2 className="mb-4 font-semibold">Uitgaven per winkel</h2>
          <Bars slices={s.byStore} total={s.byStore.reduce((a, b) => a + b.cents, 0)} color="var(--color-sky-500)" format={(c) => euro(c)} />
          {s.looseReceipts > 0 && (
            <p className="mt-3 text-xs text-slate-500">
              Inclusief {s.looseReceipts} kasticket(ten) zonder bankverrichting, bijvoorbeeld cash betaald.
            </p>
          )}
        </section>
      </div>

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-semibold">Laatste verrichtingen</h2>
          <Link href={`/financien/verrichtingen?maand=${month}`} className="text-sm text-indigo-600">
            Alle verrichtingen ›
          </Link>
        </div>
        <TransactionList rows={recent} categories={await getCategoryOptions()} canWrite={canWrite} />
      </section>
    </div>
  );
}
