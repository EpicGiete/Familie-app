// Inlezen van CSV-exports uit de bank (gemaakt voor BNP Paribas Fortis Easy Banking,
// maar werkt met de meeste Belgische banken dankzij herkenning van kolomnamen).

export type ParsedTransaction = {
  bookingDate: string; // YYYY-MM-DD
  amountCents: number;
  counterparty: string | null;
  counterpartyIban: string | null;
  description: string | null;
  accountIban: string | null;
  reference: string | null; // volgnummer van de bank, als dat er is
};

export type ParseResult = {
  transactions: ParsedTransaction[];
  skipped: number;
  columns: Record<Field, number | undefined>;
  headers: string[];
};

type Field = "date" | "amount" | "counterparty" | "counterpartyIban" | "description" | "details" | "account" | "reference" | "status";

// Mogelijke kolomnamen (kleine letters, zonder accenten) in NL, FR en EN.
const ALIASES: Record<Field, string[]> = {
  date: ["uitvoeringsdatum", "boekingsdatum", "datum", "date d'execution", "date d execution", "date de comptabilisation", "date", "execution date", "booking date"],
  amount: ["bedrag", "montant", "amount"],
  counterparty: ["naam van de tegenpartij", "naam tegenpartij", "nom de la contrepartie", "name of the counterparty", "counterparty name", "tegenpartij naam"],
  counterpartyIban: ["tegenpartij", "rekening tegenpartij", "rekeningnummer tegenpartij", "contrepartie", "compte de la contrepartie", "counterparty", "counterparty account"],
  description: ["mededeling", "communication", "message", "omschrijving"],
  details: ["details", "detail"],
  account: ["rekeningnummer", "rekening", "numero de compte", "compte", "account number", "account"],
  reference: ["volgnummer", "numero de sequence", "sequence number", "referentie", "reference"],
  status: ["status", "statut"],
};

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/^﻿/, "")
    .trim();

/** Bestand decoderen: UTF-8 als dat lukt, anders Windows-1252 (oudere bankexports). */
export function decode(buffer: ArrayBuffer) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer).replace(/^﻿/, "");
  } catch {
    return new TextDecoder("windows-1252").decode(buffer);
  }
}

/** Eenvoudige CSV-lezer met ondersteuning voor aanhalingstekens. */
export function parseCsvRows(text: string): string[][] {
  const firstLine = text.split(/\r?\n/, 1)[0];
  const delimiter = [";", ",", "\t"].sort((a, b) => firstLine.split(b).length - firstLine.split(a).length)[0];
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === delimiter) {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      if (row.some((f) => f.trim() !== "")) rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f.trim() !== "")) rows.push(row);
  return rows;
}

export function parseAmount(raw: string): number | null {
  let s = raw.replace(/[€\s ]/g, "").replace(/EUR/i, "").replace("−", "-");
  if (!s) return null;
  // "1.234,56" of "1,234.56" of "-12,30"
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > lastDot) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(/,/g, "");
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

export function parseDate(raw: string): string | null {
  const s = raw.trim();
  let m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
}

const cleanIban = (s: string | undefined) => {
  const v = (s ?? "").replace(/\s/g, "").toUpperCase();
  return /^[A-Z]{2}\d{2}[A-Z0-9]{8,30}$/.test(v) ? v : null;
};

function findColumns(headers: string[]) {
  const normalized = headers.map(norm);
  const used = new Set<number>();
  const columns = {} as Record<Field, number | undefined>;
  // Langste aliassen eerst, zodat "naam van de tegenpartij" niet als "tegenpartij" telt.
  const pairs = (Object.entries(ALIASES) as [Field, string[]][])
    .flatMap(([field, names]) => names.map((name) => ({ field, name })))
    .sort((a, b) => b.name.length - a.name.length);
  for (const { field, name } of pairs) {
    if (columns[field] !== undefined) continue;
    const idx = normalized.findIndex((h, i) => !used.has(i) && h === name);
    if (idx >= 0) {
      columns[field] = idx;
      used.add(idx);
    }
  }
  return columns;
}

export function parseBankCsv(text: string): ParseResult {
  const rows = parseCsvRows(text);
  if (rows.length < 2) throw new Error("Het bestand bevat geen verrichtingen.");
  // De kopregel is de eerste regel met een datum- én bedragkolom (sommige exports hebben eerst info-regels).
  let headerIdx = 0;
  let columns = findColumns(rows[0]);
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    const c = findColumns(rows[i]);
    if (c.date !== undefined && c.amount !== undefined) {
      headerIdx = i;
      columns = c;
      break;
    }
  }
  if (columns.date === undefined || columns.amount === undefined) {
    throw new Error("Kolommen voor datum en bedrag niet gevonden. Is dit een CSV-export van je bank?");
  }
  const headers = rows[headerIdx];
  const transactions: ParsedTransaction[] = [];
  let skipped = 0;
  const get = (row: string[], f: Field) => (columns[f] !== undefined ? (row[columns[f]!] ?? "").trim() : "");
  for (const row of rows.slice(headerIdx + 1)) {
    const bookingDate = parseDate(get(row, "date"));
    const amountCents = parseAmount(get(row, "amount"));
    const status = norm(get(row, "status"));
    if (!bookingDate || amountCents === null || /geweigerd|refuse|rejected/.test(status)) {
      skipped++;
      continue;
    }
    const ibanField = get(row, "counterpartyIban");
    const description = [get(row, "description"), get(row, "details")].filter(Boolean).join(" · ") || null;
    transactions.push({
      bookingDate,
      amountCents,
      counterparty: get(row, "counterparty") || (cleanIban(ibanField) ? null : ibanField || null),
      counterpartyIban: cleanIban(ibanField),
      description,
      accountIban: cleanIban(get(row, "account")),
      reference: get(row, "reference") || null,
    });
  }
  return { transactions, skipped, columns, headers };
}
