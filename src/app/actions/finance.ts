"use server";

import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import * as z from "zod";
import { db } from "@/db";
import { bankAccounts, categoryRules, transactions } from "@/db/schema";
import { requireAccess } from "@/lib/auth";
import { decode, parseBankCsv } from "@/lib/bank-csv";
import { findOrCreateAccount, importTransactions, normalizeKey } from "@/lib/finance";
import type { FormState } from "@/lib/validation";

export async function importCsv(_: FormState, formData: FormData): Promise<FormState> {
  await requireAccess("finance", "write");
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Kies een CSV-bestand." };
  if (file.size > 10 * 1024 * 1024) return { error: "Het bestand is groter dan 10 MB." };
  let parsed;
  try {
    parsed = parseBankCsv(decode(await file.arrayBuffer()));
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Het bestand kon niet gelezen worden." };
  }
  if (!parsed.transactions.length) return { error: "Geen verrichtingen gevonden in het bestand." };

  // Per rekening importeren. Zonder IBAN in het bestand: de gekozen rekening.
  const chosen = String(formData.get("accountId") ?? "");
  const groups = new Map<string, typeof parsed.transactions>();
  for (const t of parsed.transactions) {
    const key = t.accountIban ?? (chosen ? `id:${chosen}` : "");
    if (!key) return { error: "Het bestand vermeldt geen rekeningnummer. Kies eerst een rekening." };
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  let added = 0;
  let duplicates = 0;
  let linked = 0;
  for (const [key, list] of groups) {
    const accountId = key.startsWith("id:") ? z.uuid().parse(key.slice(3)) : (await findOrCreateAccount(key)).id;
    const res = await importTransactions(accountId, list);
    added += res.added;
    duplicates += res.duplicates;
    linked += res.linked;
  }
  revalidatePath("/financien", "layout");
  const parts = [`${added} nieuwe verrichtingen geïmporteerd`];
  if (duplicates) parts.push(`${duplicates} waren al eerder geïmporteerd`);
  if (parsed.skipped) parts.push(`${parsed.skipped} regels overgeslagen (geweigerd of onleesbaar)`);
  if (linked) parts.push(`${linked} kasticketten gekoppeld`);
  return { ok: parts.join(", ") + "." };
}

export async function setTransactionCategory(id: string, categoryId: string | null, remember: boolean) {
  await requireAccess("finance", "write");
  const txId = z.uuid().parse(id);
  const [tx] = await db.select().from(transactions).where(eq(transactions.id, txId));
  if (!tx) return;
  await db.update(transactions).set({ categoryId }).where(eq(transactions.id, txId));
  if (remember && categoryId && tx.counterparty) {
    const pattern = normalizeKey(tx.counterparty);
    await db
      .insert(categoryRules)
      .values({ pattern, categoryId })
      .onConflictDoUpdate({ target: categoryRules.pattern, set: { categoryId } });
    // Ook andere, nog niet ingedeelde verrichtingen van deze tegenpartij meteen indelen.
    await db
      .update(transactions)
      .set({ categoryId })
      .where(and(eq(transactions.counterparty, tx.counterparty), isNull(transactions.categoryId)));
  }
  revalidatePath("/financien", "layout");
}

export async function renameAccount(formData: FormData) {
  await requireAccess("finance", "write");
  const id = z.uuid().parse(formData.get("id"));
  const name = z.string().trim().min(1).max(60).parse(formData.get("name"));
  await db.update(bankAccounts).set({ name }).where(eq(bankAccounts.id, id));
  revalidatePath("/financien", "layout");
}
