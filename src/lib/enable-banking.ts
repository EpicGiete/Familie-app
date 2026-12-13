import "server-only";
import { createSign } from "node:crypto";
import { readFileSync } from "node:fs";
import { and, eq, gte, isNotNull, like, not } from "drizzle-orm";
import { db } from "@/db";
import { bankAccounts, bankConnections, transactions } from "@/db/schema";
import type { ParsedTransaction } from "./bank-csv";
import { findOrCreateAccount, importTransactions } from "./finance";
import { addDays, todayLocal } from "./time";

// Enable Banking: erkende PSD2-dienst. Gratis voor je eigen rekeningen ("restricted mode").
// Documentatie: https://enablebanking.com/docs/api/reference/
const API = process.env.ENABLEBANKING_API_URL ?? "https://api.enablebanking.com";

export function isConfigured() {
  return !!process.env.ENABLEBANKING_APP_ID && !!(process.env.ENABLEBANKING_PRIVATE_KEY || process.env.ENABLEBANKING_KEY_FILE);
}

function privateKey() {
  if (process.env.ENABLEBANKING_PRIVATE_KEY) return process.env.ENABLEBANKING_PRIVATE_KEY.replace(/\\n/g, "\n");
  try {
    return readFileSync(process.env.ENABLEBANKING_KEY_FILE!, "utf8");
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "EACCES") throw new Error("De app mag secrets/enablebanking.pem niet lezen. Voer uit: chmod 644 secrets/enablebanking.pem");
    if (code === "ENOENT") throw new Error("secrets/enablebanking.pem niet gevonden. Zet het .pem-bestand van Enable Banking in de map secrets.");
    throw err;
  }
}

const b64url = (v: string | Buffer) => Buffer.from(v).toString("base64url");

function jwt() {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ typ: "JWT", alg: "RS256", kid: process.env.ENABLEBANKING_APP_ID }));
  const claims = b64url(JSON.stringify({ iss: "enablebanking.com", aud: "api.enablebanking.com", iat: now, exp: now + 3600 }));
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${claims}`);
  return `${header}.${claims}.${b64url(signer.sign(privateKey()))}`;
}

async function api<T>(method: "GET" | "POST" | "DELETE", path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${jwt()}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Enable Banking antwoordde met ${res.status}${text ? `: ${text.slice(0, 200)}` : ""}`);
  }
  return (await res.json()) as T;
}

type Aspsp = { name: string; country: string; maximum_consent_validity?: number };

export async function findBank(name = process.env.ENABLEBANKING_BANK ?? "BNP Paribas Fortis", country = "BE") {
  const { aspsps } = await api<{ aspsps: Aspsp[] }>("GET", `/aspsps?country=${country}&psu_type=personal`);
  const bank = aspsps.find((a) => a.name.toLowerCase() === name.toLowerCase()) ?? aspsps.find((a) => a.name.toLowerCase().includes(name.toLowerCase()));
  if (!bank) throw new Error(`Bank '${name}' niet gevonden bij Enable Banking.`);
  return bank;
}

/** Start de toestemming bij de bank. Geeft de URL waar de gebruiker zich aanmeldt (itsme of kaartlezer). */
export async function startAuthorization(redirectUrl: string, state: string) {
  const bank = await findBank();
  const maxSeconds = bank.maximum_consent_validity ?? 90 * 86_400;
  const validUntil = new Date(Date.now() + Math.min(maxSeconds, 180 * 86_400) * 1000 - 60_000);
  const { url } = await api<{ url: string }>("POST", "/auth", {
    access: { valid_until: validUntil.toISOString() },
    aspsp: { name: bank.name, country: bank.country },
    state,
    redirect_url: redirectUrl,
    psu_type: "personal",
  });
  return url;
}

type Session = {
  session_id: string;
  aspsp: { name: string; country: string };
  access: { valid_until: string };
  accounts: { uid: string; account_id?: { iban?: string }; name?: string; product?: string }[];
};

/** Na terugkeer van de bank: sessie aanmaken, rekeningen bewaren en meteen ophalen. */
export async function completeAuthorization(code: string) {
  const session = await api<Session>("POST", "/sessions", { code });
  const [conn] = await db
    .insert(bankConnections)
    .values({
      aspspName: session.aspsp.name,
      aspspCountry: session.aspsp.country,
      sessionId: session.session_id,
      validUntil: new Date(session.access.valid_until),
    })
    .returning();
  for (const acc of session.accounts) {
    const iban = acc.account_id?.iban?.replace(/\s/g, "").toUpperCase();
    if (!iban) continue;
    const account = await findOrCreateAccount(iban, "enablebanking");
    await db
      .update(bankAccounts)
      .set({
        source: "enablebanking",
        externalId: acc.uid,
        connectionId: conn.id,
        ...(account.name.startsWith("Rekening ••••") && (acc.name || acc.product) ? { name: acc.name || acc.product! } : {}),
      })
      .where(eq(bankAccounts.id, account.id));
  }
  // Opnieuw verbonden (bv. na verlopen toestemming): de oude koppeling met dezelfde bank vervalt.
  await db
    .delete(bankConnections)
    .where(and(eq(bankConnections.aspspName, conn.aspspName), not(eq(bankConnections.id, conn.id))));
  await syncConnection(conn.id);
  return conn;
}

type EbTransaction = {
  entry_reference?: string | null;
  transaction_id?: string | null;
  transaction_amount: { amount: string; currency: string };
  credit_debit_indicator: "CRDT" | "DBIT";
  status?: string;
  booking_date?: string | null;
  value_date?: string | null;
  transaction_date?: string | null;
  creditor?: { name?: string | null } | null;
  creditor_account?: { iban?: string | null } | null;
  debtor?: { name?: string | null } | null;
  debtor_account?: { iban?: string | null } | null;
  remittance_information?: string[] | null;
};

function toParsed(t: EbTransaction, accountIban: string | null): ParsedTransaction | null {
  if (t.status && t.status !== "BOOK") return null; // nog niet geboekt
  const date = t.booking_date ?? t.value_date ?? t.transaction_date;
  if (!date) return null;
  const debit = t.credit_debit_indicator === "DBIT";
  const cents = Math.round(Math.abs(Number(t.transaction_amount.amount)) * 100);
  const other = debit ? { name: t.creditor?.name, iban: t.creditor_account?.iban } : { name: t.debtor?.name, iban: t.debtor_account?.iban };
  const ref = t.entry_reference || t.transaction_id;
  return {
    bookingDate: date.slice(0, 10),
    amountCents: debit ? -cents : cents,
    counterparty: other.name ?? null,
    counterpartyIban: other.iban?.replace(/\s/g, "").toUpperCase() ?? null,
    description: t.remittance_information?.filter(Boolean).join(" ") || null,
    accountIban,
    reference: ref ? `eb:${ref}` : null,
  };
}

export async function syncConnection(connectionId: string) {
  const [conn] = await db.select().from(bankConnections).where(eq(bankConnections.id, connectionId));
  if (!conn) return;
  try {
    if (conn.validUntil < new Date()) throw new Error("De toestemming bij de bank is verlopen. Verbind opnieuw.");
    const accounts = await db.select().from(bankAccounts).where(and(eq(bankAccounts.connectionId, conn.id), isNotNull(bankAccounts.externalId)));
    for (const acc of accounts) {
      // Eerste keer: 90 dagen terug. Daarna vanaf een week voor de laatste synchronisatie.
      const from = conn.lastSyncedAt ? addDays(conn.lastSyncedAt.toISOString().slice(0, 10), -7) : addDays(todayLocal(), -90);
      const list: EbTransaction[] = [];
      let key: string | undefined;
      do {
        const qs = new URLSearchParams({ date_from: from, ...(key ? { continuation_key: key } : {}) });
        const page = await api<{ transactions: EbTransaction[]; continuation_key?: string | null }>(
          "GET",
          `/accounts/${acc.externalId}/transactions?${qs}`,
        );
        list.push(...page.transactions);
        key = page.continuation_key ?? undefined;
      } while (key && list.length < 5000);

      const parsed = list.map((t) => toParsed(t, acc.iban)).filter((t): t is ParsedTransaction => !!t);
      // Verrichtingen die al via een CSV-import binnenkwamen niet dubbel toevoegen (zelfde dag en bedrag).
      const existing = await db
        .select({ d: transactions.bookingDate, a: transactions.amountCents })
        .from(transactions)
        .where(and(eq(transactions.accountId, acc.id), gte(transactions.bookingDate, from), not(like(transactions.externalRef, "ref:eb:%"))));
      const pool = new Map<string, number>();
      for (const e of existing) pool.set(`${e.d}|${e.a}`, (pool.get(`${e.d}|${e.a}`) ?? 0) + 1);
      const already = new Set(
        (
          await db
            .select({ r: transactions.externalRef })
            .from(transactions)
            .where(and(eq(transactions.accountId, acc.id), like(transactions.externalRef, "ref:eb:%")))
        ).map((x) => x.r),
      );
      const fresh = parsed.filter((t) => {
        if (already.has(`ref:${t.reference}`)) return true; // wordt toch overgeslagen door de unieke sleutel
        const k = `${t.bookingDate}|${t.amountCents}`;
        const n = pool.get(k) ?? 0;
        if (n > 0) {
          pool.set(k, n - 1);
          return false;
        }
        return true;
      });
      await importTransactions(acc.id, fresh);

      const { balances } = await api<{ balances: { balance_amount: { amount: string }; balance_type: string }[] }>(
        "GET",
        `/accounts/${acc.externalId}/balances`,
      );
      const bal = ["CLAV", "ITAV", "CLBD", "XPCD", "ITBD"].map((t) => balances.find((b) => b.balance_type === t)).find(Boolean) ?? balances[0];
      if (bal) {
        await db
          .update(bankAccounts)
          .set({ balanceCents: Math.round(Number(bal.balance_amount.amount) * 100), balanceAt: new Date() })
          .where(eq(bankAccounts.id, acc.id));
      }
    }
    await db.update(bankConnections).set({ lastSyncedAt: new Date(), lastError: null }).where(eq(bankConnections.id, conn.id));
  } catch (err) {
    await db
      .update(bankConnections)
      .set({ lastError: err instanceof Error ? err.message : String(err) })
      .where(eq(bankConnections.id, conn.id));
  }
}

export async function syncAllConnections() {
  if (!isConfigured()) return;
  const conns = await db.select({ id: bankConnections.id }).from(bankConnections);
  for (const c of conns) await syncConnection(c.id);
}
