"use client";

import { useState, useTransition } from "react";
import { setTransactionCategory } from "@/app/actions/finance";
import type { TransactionRow } from "@/lib/finance-queries";

type Category = { id: string; name: string; icon: string };

const euro = (c: number) =>
  new Intl.NumberFormat("nl-BE", { style: "currency", currency: "EUR", signDisplay: "exceptZero" }).format(c / 100);
const day = (d: string) =>
  new Intl.DateTimeFormat("nl-BE", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));

export function TransactionList({ rows, categories, canWrite, showRemember }: { rows: TransactionRow[]; categories: Category[]; canWrite: boolean; showRemember?: boolean }) {
  const [remember, setRemember] = useState(true);
  const [pending, startTransition] = useTransition();
  if (!rows.length) return <p className="text-sm text-slate-400">Geen verrichtingen gevonden.</p>;
  return (
    <div className="space-y-2">
      {canWrite && showRemember && (
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          Onthoud mijn keuze voor alle verrichtingen van dezelfde tegenpartij
        </label>
      )}
      <ul className={`divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white ${pending ? "opacity-70" : ""}`}>
        {rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
            <span className="w-14 shrink-0 text-sm text-slate-500">{day(r.bookingDate)}</span>
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">
                {r.store ?? r.counterparty ?? "Onbekend"}
                {r.receiptId && <span className="ml-2 text-xs" title="Kasticket gekoppeld">🧾</span>}
              </div>
              {r.description && <div className="truncate text-xs text-slate-500">{r.description}</div>}
            </div>
            <span className={`tabular-nums font-medium ${r.amountCents > 0 ? "text-green-700" : ""}`}>{euro(r.amountCents)}</span>
            {canWrite ? (
              <select
                className={`input w-full py-1 text-sm sm:w-52 ${r.categoryId ? "" : "border-amber-400 bg-amber-50"}`}
                value={r.categoryId ?? ""}
                onChange={(e) => {
                  const value = e.target.value || null;
                  startTransition(() => setTransactionCategory(r.id, value, remember && !!showRemember));
                }}
              >
                <option value="">❔ Indelen…</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.icon} {c.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-sm text-slate-500">
                {categories.find((c) => c.id === r.categoryId)?.name ?? "Niet ingedeeld"}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
