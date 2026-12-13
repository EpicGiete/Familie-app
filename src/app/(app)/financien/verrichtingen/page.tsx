import Link from "next/link";
import { requireAccess } from "@/lib/auth";
import { hasAccess } from "@/lib/permissions";
import { getCategoryOptions, getTransactionRows } from "@/lib/finance-queries";
import { shiftMonth } from "@/lib/finance-report";
import { formatMonth, todayLocal } from "@/lib/time";
import { TransactionList } from "@/components/finance/transaction-list";

export const metadata = { title: "Verrichtingen" };

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<{ maand?: string; categorie?: string; zoek?: string }>;
}) {
  const user = await requireAccess("finance", "read");
  const p = await searchParams;
  const month = p.maand && /^\d{4}-\d{2}$/.test(p.maand) ? p.maand : p.zoek ? undefined : todayLocal().slice(0, 7);
  const categories = await getCategoryOptions();
  const rows = await getTransactionRows({ month, category: p.categorie, search: p.zoek?.trim() || undefined });
  const qs = (extra: Record<string, string | undefined>) => {
    const sp = new URLSearchParams();
    const merged = { maand: month, categorie: p.categorie, zoek: p.zoek, ...extra };
    for (const [k, v] of Object.entries(merged)) if (v) sp.set(k, v);
    return `/financien/verrichtingen?${sp}`;
  };
  return (
    <div className="space-y-4">
      <Link href={`/financien${month ? `?maand=${month}` : ""}`} className="text-sm text-indigo-600">
        ‹ Terug naar het overzicht
      </Link>
      <h1 className="text-2xl font-semibold">Verrichtingen</h1>
      <form className="flex flex-wrap gap-2" action="/financien/verrichtingen">
        {month && <input type="hidden" name="maand" value={month} />}
        <input className="input flex-1" name="zoek" defaultValue={p.zoek} placeholder="Zoek op tegenpartij of mededeling" />
        <select className="input w-auto" name="categorie" defaultValue={p.categorie ?? ""}>
          <option value="">Alle categorieën</option>
          <option value="none">❔ Nog in te delen</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.icon} {c.name}
            </option>
          ))}
        </select>
        <button className="btn-secondary">Filteren</button>
      </form>
      {month && (
        <div className="flex items-center gap-3 text-sm">
          <Link href={qs({ maand: shiftMonth(month, -1) })} className="btn-secondary px-3 py-1">‹</Link>
          <span className="font-medium first-letter:uppercase">{formatMonth(month)}</span>
          <Link href={qs({ maand: shiftMonth(month, 1) })} className="btn-secondary px-3 py-1">›</Link>
        </div>
      )}
      <TransactionList rows={rows} categories={categories} canWrite={hasAccess(user.permissions, "finance", "write")} showRemember />
    </div>
  );
}
