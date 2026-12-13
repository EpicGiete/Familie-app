import "server-only";
import { and, between, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { financeCategories, receipts, stores, transactions } from "@/db/schema";
import { addDays } from "./time";

export function monthRange(month: string) {
  const [y, m] = month.split("-").map(Number);
  const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  return { from: `${month}-01`, to: addDays(next, -1) };
}

export function shiftMonth(month: string, n: number) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}

export type Slice = { key: string; label: string; icon?: string; cents: number };

/**
 * Overzicht van een maand. Bron: bankverrichtingen, aangevuld met kasticketten
 * die (nog) niet aan een bankverrichting gekoppeld zijn, zoals cash-betalingen.
 */
export async function monthSummary(month: string) {
  const { from, to } = monthRange(month);
  const cats = await db.select().from(financeCategories);
  const catById = new Map(cats.map((c) => [c.id, c]));
  const allStores = await db.select().from(stores);
  const storeById = new Map(allStores.map((s) => [s.id, s]));

  const txs = await db
    .select()
    .from(transactions)
    .where(between(transactions.bookingDate, from, to))
    .orderBy(desc(transactions.bookingDate), desc(transactions.createdAt));
  const loose = await db
    .select()
    .from(receipts)
    .where(and(between(receipts.purchasedOn, from, to), isNull(receipts.transactionId), eq(receipts.status, "done")));

  let income = 0;
  let expenses = 0;
  const byCategory = new Map<string, Slice>();
  const byStore = new Map<string, Slice>();
  const addTo = (map: Map<string, Slice>, key: string, label: string, cents: number, icon?: string) => {
    const cur = map.get(key) ?? { key, label, icon, cents: 0 };
    cur.cents += cents;
    map.set(key, cur);
  };

  for (const t of txs) {
    const cat = t.categoryId ? catById.get(t.categoryId) : undefined;
    if (cat?.kind === "transfer") continue;
    if (t.amountCents > 0) {
      income += t.amountCents;
      continue;
    }
    const cents = -t.amountCents;
    expenses += cents;
    addTo(byCategory, cat?.id ?? "none", cat?.name ?? "Nog in te delen", cents, cat?.icon ?? "❔");
    if (t.storeId && storeById.has(t.storeId)) addTo(byStore, t.storeId, storeById.get(t.storeId)!.name, cents);
  }
  for (const r of loose) {
    if (!r.totalCents) continue;
    const store = r.storeId ? storeById.get(r.storeId) : undefined;
    const cat = catById.get(store?.categoryId ?? "boodschappen");
    expenses += r.totalCents;
    addTo(byCategory, cat?.id ?? "boodschappen", cat?.name ?? "Boodschappen", r.totalCents, cat?.icon);
    if (store) addTo(byStore, store.id, store.name, r.totalCents);
  }
  const sort = (m: Map<string, Slice>) => [...m.values()].sort((a, b) => b.cents - a.cents);
  return {
    income,
    expenses,
    byCategory: sort(byCategory),
    byStore: sort(byStore),
    transactions: txs,
    uncategorized: txs.filter((t) => !t.categoryId).length,
    looseReceipts: loose.length,
  };
}
