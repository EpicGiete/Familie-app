import "server-only";
import { and, asc, between, desc, eq, ilike, isNull, or, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { bankAccounts, financeCategories, receipts, stores, transactions } from "@/db/schema";
import { monthRange } from "./finance-report";

export type TransactionRow = {
  id: string;
  bookingDate: string;
  amountCents: number;
  counterparty: string | null;
  description: string | null;
  categoryId: string | null;
  store: string | null;
  account: string;
  receiptId: string | null;
};

export async function getTransactionRows(opts: { month?: string; category?: string; search?: string; limit?: number }) {
  const where: SQL[] = [];
  if (opts.month) {
    const { from, to } = monthRange(opts.month);
    where.push(between(transactions.bookingDate, from, to));
  }
  if (opts.category === "none") where.push(isNull(transactions.categoryId));
  else if (opts.category) where.push(eq(transactions.categoryId, opts.category));
  if (opts.search) {
    const q = `%${opts.search}%`;
    where.push(or(ilike(transactions.counterparty, q), ilike(transactions.description, q))!);
  }
  const rows = await db
    .select({
      id: transactions.id,
      bookingDate: transactions.bookingDate,
      amountCents: transactions.amountCents,
      counterparty: transactions.counterparty,
      description: transactions.description,
      categoryId: transactions.categoryId,
      store: stores.name,
      account: bankAccounts.name,
      receiptId: receipts.id,
    })
    .from(transactions)
    .innerJoin(bankAccounts, eq(bankAccounts.id, transactions.accountId))
    .leftJoin(stores, eq(stores.id, transactions.storeId))
    .leftJoin(receipts, eq(receipts.transactionId, transactions.id))
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(transactions.bookingDate), desc(transactions.createdAt))
    .limit(opts.limit ?? 500);
  return rows satisfies TransactionRow[];
}

export async function getCategoryOptions() {
  return db
    .select({ id: financeCategories.id, name: financeCategories.name, icon: financeCategories.icon })
    .from(financeCategories)
    .orderBy(asc(financeCategories.sort));
}
