import "server-only";
import { createHash } from "node:crypto";
import { and, between, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { bankAccounts, categoryRules, receipts, stores, transactions } from "@/db/schema";
import type { ParsedTransaction } from "./bank-csv";
import { addDays } from "./time";

export const euro = (cents: number, opts: { sign?: boolean } = {}) =>
  new Intl.NumberFormat("nl-BE", {
    style: "currency",
    currency: "EUR",
    signDisplay: opts.sign ? "exceptZero" : "auto",
  }).format(cents / 100);

export const normalizeKey = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

type Rule = { pattern: string; categoryId: string | null; storeId: string | null };

export async function loadRules(): Promise<Rule[]> {
  const rules = await db
    .select({ pattern: categoryRules.pattern, categoryId: categoryRules.categoryId, storeId: categoryRules.storeId })
    .from(categoryRules);
  return rules.sort((a, b) => b.pattern.length - a.pattern.length);
}

/** Zoek de eerste regel waarvan het patroon als woord(deel) voorkomt in de tekst. */
export function classify(rules: Rule[], ...parts: (string | null | undefined)[]) {
  const text = ` ${normalizeKey(parts.filter(Boolean).join(" "))} `;
  for (const r of rules) {
    const p = r.pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`(^|[^a-z0-9])${p}([^a-z0-9]|$)`).test(text)) return r;
  }
  return null;
}

const INCOME_WORDS = /\b(loon|salaris|wedde|vakantiegeld|eindejaarspremie|kinderbijslag|groeipakket|salaire|pecule)\b/i;

export async function importTransactions(accountId: string, list: ParsedTransaction[]) {
  const rules = await loadRules();
  const own = await db.select({ iban: bankAccounts.iban }).from(bankAccounts);
  const ownIbans = new Set(own.map((a) => a.iban).filter(Boolean));
  const seen = new Map<string, number>();
  const rows = list.map((t) => {
    const base = [t.bookingDate, t.amountCents, t.counterparty ?? "", t.counterpartyIban ?? "", t.description ?? ""].join("|");
    // Twee identieke verrichtingen op dezelfde dag (bv. twee keer koffie) blijven apart bestaan.
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    const externalRef = t.reference ? `ref:${t.reference}` : `h:${createHash("sha1").update(`${base}|${n}`).digest("hex")}`;
    const rule = classify(rules, t.counterparty, t.description);
    let categoryId = rule?.categoryId ?? null;
    if (!categoryId && t.counterpartyIban && ownIbans.has(t.counterpartyIban)) categoryId = "intern";
    if (!categoryId && t.amountCents > 0 && INCOME_WORDS.test(`${t.counterparty} ${t.description}`)) categoryId = "inkomen";
    return {
      accountId,
      bookingDate: t.bookingDate,
      amountCents: t.amountCents,
      counterparty: t.counterparty,
      counterpartyIban: t.counterpartyIban,
      description: t.description,
      categoryId,
      storeId: rule?.storeId ?? null,
      externalRef,
    };
  });
  let added = 0;
  for (let i = 0; i < rows.length; i += 500) {
    const inserted = await db
      .insert(transactions)
      .values(rows.slice(i, i + 500))
      .onConflictDoNothing()
      .returning({ id: transactions.id });
    added += inserted.length;
  }
  const linked = await matchReceipts();
  return { added, duplicates: rows.length - added, linked };
}

/** Rekening zoeken of aanmaken op basis van IBAN. */
export async function findOrCreateAccount(iban: string, source = "csv") {
  const [existing] = await db.select().from(bankAccounts).where(eq(bankAccounts.iban, iban));
  if (existing) return existing;
  const [created] = await db
    .insert(bankAccounts)
    .values({ iban, name: `Rekening •••• ${iban.slice(-4)}`, source })
    .returning();
  return created;
}

/**
 * Kasticketten koppelen aan bankverrichtingen: zelfde bedrag, betaald op de dag van aankoop
 * of tot 5 dagen later (kaartbetalingen worden soms later geboekt). Zo telt een uitgave maar één keer.
 */
export async function matchReceipts() {
  const open = await db
    .select()
    .from(receipts)
    .where(and(isNull(receipts.transactionId), eq(receipts.status, "done")));
  let linked = 0;
  for (const r of open) {
    if (!r.totalCents || !r.purchasedOn) continue;
    const taken = db.select({ id: receipts.transactionId }).from(receipts).where(sql`${receipts.transactionId} is not null`);
    const candidates = await db
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.amountCents, -r.totalCents),
          between(transactions.bookingDate, r.purchasedOn, addDays(r.purchasedOn, 5)),
          sql`${transactions.id} not in (${taken})`,
        ),
      )
      .orderBy(transactions.bookingDate);
    const best = candidates.find((c) => r.storeId && c.storeId === r.storeId) ?? candidates[0];
    if (!best) continue;
    await db.update(receipts).set({ transactionId: best.id }).where(eq(receipts.id, r.id));
    if (!best.storeId || !best.categoryId) {
      const [store] = r.storeId ? await db.select().from(stores).where(eq(stores.id, r.storeId)) : [];
      await db
        .update(transactions)
        .set({
          storeId: best.storeId ?? r.storeId,
          categoryId: best.categoryId ?? store?.categoryId ?? "boodschappen",
        })
        .where(eq(transactions.id, best.id));
    }
    linked++;
  }
  return linked;
}

/** Winkel zoeken op naam (via de regels), of een nieuwe aanmaken. */
export async function findOrCreateStore(name: string, categoryId = "boodschappen") {
  const rules = await loadRules();
  const rule = classify(rules, name);
  if (rule?.storeId) {
    const [store] = await db.select().from(stores).where(eq(stores.id, rule.storeId));
    if (store) return store;
  }
  const key = normalizeKey(name);
  const [existing] = await db.select().from(stores).where(eq(stores.key, key));
  if (existing) return existing;
  const [store] = await db.insert(stores).values({ name, key, categoryId }).returning();
  await db.insert(categoryRules).values({ pattern: key, categoryId, storeId: store.id }).onConflictDoNothing();
  return store;
}

export async function recentAccounts() {
  return db.select().from(bankAccounts).orderBy(desc(bankAccounts.createdAt));
}
