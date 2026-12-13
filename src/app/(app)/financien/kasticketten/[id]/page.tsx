import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import * as z from "zod";
import { db } from "@/db";
import { receiptLines, receipts, stores, transactions } from "@/db/schema";
import { requireAccess } from "@/lib/auth";
import { hasAccess } from "@/lib/permissions";
import { euro } from "@/lib/finance";
import { CATEGORIES } from "@/lib/shopping";
import { deleteReceipt, updateReceipt } from "@/app/actions/receipts";

export const metadata = { title: "Kasticket" };

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireAccess("finance", "read");
  const canWrite = hasAccess(user.permissions, "finance", "write");
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const [row] = await db
    .select({ r: receipts, store: stores.name })
    .from(receipts)
    .leftJoin(stores, eq(stores.id, receipts.storeId))
    .where(eq(receipts.id, id.data));
  if (!row) notFound();
  const { r } = row;
  const lines = await db.select().from(receiptLines).where(eq(receiptLines.receiptId, r.id)).orderBy(asc(receiptLines.id));
  const [tx] = r.transactionId ? await db.select().from(transactions).where(eq(transactions.id, r.transactionId)) : [];
  const cat = (id: string | null) => CATEGORIES.find((c) => c.id === id);

  return (
    <div className="space-y-6">
      <Link href="/financien/kasticketten" className="text-sm text-indigo-600">
        ‹ Alle kasticketten
      </Link>
      <h1 className="text-2xl font-semibold">
        🧾 {row.store ?? "Kasticket"} {r.totalCents ? `· ${euro(r.totalCents)}` : ""}
      </h1>
      <div className="grid gap-6 md:grid-cols-[1fr_280px]">
        <div className="space-y-6">
          {canWrite && (
            <form action={updateReceipt} className="card grid gap-3 sm:grid-cols-3">
              <input type="hidden" name="id" value={r.id} />
              <label className="block text-sm">
                Winkel
                <input className="input mt-1" name="store" defaultValue={row.store ?? ""} required />
              </label>
              <label className="block text-sm">
                Datum
                <input className="input mt-1" type="date" name="purchasedOn" defaultValue={r.purchasedOn ?? ""} required />
              </label>
              <label className="block text-sm">
                Totaal (€)
                <input className="input mt-1" name="total" inputMode="decimal" defaultValue={((r.totalCents ?? 0) / 100).toFixed(2).replace(".", ",")} required />
              </label>
              <div className="sm:col-span-3">
                <button className="btn-primary">Opslaan</button>
              </div>
            </form>
          )}
          <div className={`rounded-lg px-4 py-3 text-sm ${tx ? "bg-green-50 text-green-800" : "bg-slate-100 text-slate-700"}`}>
            {tx
              ? `Gekoppeld aan de bankverrichting van ${tx.bookingDate} (${euro(tx.amountCents)}, ${tx.counterparty ?? "onbekend"}).`
              : "Nog niet gekoppeld aan een bankverrichting. Dat gebeurt automatisch zodra die geïmporteerd is. Betaalde je cash, dan blijft het een aparte uitgave."}
          </div>
          <section>
            <h2 className="mb-2 font-semibold">Producten</h2>
            <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
              {lines.map((l) => (
                <li key={l.id} className="flex items-center gap-3 px-4 py-2 text-sm">
                  <span title={cat(l.shoppingCategory)?.label}>{cat(l.shoppingCategory)?.icon ?? "🛍️"}</span>
                  <span className="flex-1">
                    {l.description}
                    {l.quantity && <span className="ml-2 text-slate-500">{l.quantity}</span>}
                    {l.matchedItem && <span className="ml-2 text-xs text-green-700">✓ {l.matchedItem}</span>}
                  </span>
                  <span className="tabular-nums">{euro(l.amountCents)}</span>
                </li>
              ))}
            </ul>
          </section>
          {canWrite && (
            <form action={deleteReceipt}>
              <input type="hidden" name="id" value={r.id} />
              <button className="text-sm text-red-600 hover:underline">Kasticket verwijderen</button>
            </form>
          )}
        </div>
        {r.imagePath && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/kasticket/${r.id}`} alt="Foto van het kasticket" className="w-full rounded-xl border border-slate-200" />
        )}
      </div>
    </div>
  );
}
