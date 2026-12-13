import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { receipts, stores, users } from "@/db/schema";
import { requireAccess } from "@/lib/auth";
import { hasAccess } from "@/lib/permissions";
import { euro } from "@/lib/finance";
import { ReceiptCapture } from "@/components/receipt-capture";

export const metadata = { title: "Kasticketten" };

const day = (d: string | null) =>
  d ? new Intl.DateTimeFormat("nl-BE", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`)) : "?";

export default async function ReceiptsPage() {
  const user = await requireAccess("finance", "read");
  const list = await db
    .select({ r: receipts, store: stores.name, by: users.name })
    .from(receipts)
    .leftJoin(stores, eq(stores.id, receipts.storeId))
    .leftJoin(users, eq(users.id, receipts.createdBy))
    .orderBy(desc(receipts.purchasedOn), desc(receipts.createdAt))
    .limit(200);
  return (
    <div className="space-y-6">
      <Link href="/financien" className="text-sm text-indigo-600">
        ‹ Terug naar het overzicht
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-2xl font-semibold">Kasticketten</h1>
        {hasAccess(user.permissions, "finance", "write") && <ReceiptCapture />}
      </div>
      <p className="text-sm text-slate-600">
        Een ticket wordt automatisch gekoppeld aan de bankverrichting met hetzelfde bedrag (tot 5 dagen na aankoop), zodat
        het maar één keer meetelt. Tickets zonder bankverrichting, zoals cash betalingen, tellen als aparte uitgave.
      </p>
      {list.length === 0 ? (
        <p className="text-slate-500">Nog geen kasticketten. Scan er een vanuit de boodschappenlijst of hier.</p>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
          {list.map(({ r, store, by }) => (
            <li key={r.id}>
              <Link href={`/financien/kasticketten/${r.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
                <span className="text-2xl">🧾</span>
                <div className="flex-1">
                  <div className="font-medium">{store ?? "Onbekende winkel"}</div>
                  <div className="text-xs text-slate-500">
                    {day(r.purchasedOn)}
                    {by && ` · ${by}`}
                  </div>
                </div>
                <span className={`rounded-full px-2 py-0.5 text-xs ${r.transactionId ? "bg-green-50 text-green-700" : "bg-slate-100 text-slate-600"}`}>
                  {r.transactionId ? "gekoppeld aan bank" : "nog niet gekoppeld"}
                </span>
                <span className="tabular-nums font-medium">{r.totalCents ? euro(r.totalCents) : "?"}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
