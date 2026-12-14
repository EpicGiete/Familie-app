"use client";

import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { addItem, clearChecked, deleteItem, toggleItem, updateItem } from "@/app/actions/shopping";
import { CATEGORIES } from "@/lib/shopping";

type Item = {
  id: string;
  name: string;
  quantity: string | null;
  category: string;
  storeId: string | null;
  store: string | null;
  checked: boolean;
  addedBy: string | null;
};

type Store = { id: string; name: string };
type Props = { items: Item[]; history: string[]; stores: Store[]; canWrite: boolean };

// Filter: "" = alle winkels, "none" = zonder winkel, anders een winkel-id.
const FILTER_KEY = "boodschappen-winkel";

export function ShoppingList({ items, history, stores, canWrite }: Props) {
  const [pending, startTransition] = useTransition();
  const [optimistic, applyOptimistic] = useOptimistic(
    items,
    (state: Item[], change: { type: "toggle"; id: string; checked: boolean } | { type: "add"; item: Item } | { type: "delete"; id: string }) => {
      if (change.type === "toggle") return state.map((i) => (i.id === change.id ? { ...i, checked: change.checked } : i));
      if (change.type === "delete") return state.filter((i) => i.id !== change.id);
      return [...state, change.item];
    },
  );
  const [message, setMessage] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [filter, setFilterState] = useState("");
  // Gekozen winkel onthouden op dit toestel (handig in de winkel zelf).
  useEffect(() => {
    const saved = localStorage.getItem(FILTER_KEY) ?? "";
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is pas in de browser beschikbaar
    if (saved) setFilterState(saved);
  }, []);
  const setFilter = (v: string) => {
    setFilterState(v);
    localStorage.setItem(FILTER_KEY, v);
  };
  const matchesFilter = (i: Item) => (filter === "" ? true : filter === "none" ? !i.storeId : i.storeId === filter);
  const openAll = optimistic.filter((i) => !i.checked);
  const countFor = (f: string) => openAll.filter((i) => (f === "none" ? !i.storeId : i.storeId === f)).length;

  const open = openAll.filter(matchesFilter);
  const done = optimistic.filter((i) => i.checked);
  const openNames = new Set(openAll.map((i) => i.name.toLowerCase()));
  const quick = history.filter((h) => !openNames.has(h.toLowerCase())).slice(0, 12);

  function add(name: string, quantity?: string, storeId?: string) {
    if (!name.trim()) return;
    setMessage(null);
    // Leeg veld = winkel van de vorige keer; anders de gekozen winkel (of "zonder winkel").
    const chosen = storeId === undefined || storeId === "auto" ? undefined : storeId === "none" ? null : storeId;
    startTransition(async () => {
      applyOptimistic({
        type: "add",
        item: {
          id: `tmp-${name}`,
          name,
          quantity: quantity || null,
          category: "andere",
          storeId: chosen ?? null,
          store: stores.find((s) => s.id === chosen)?.name ?? null,
          checked: false,
          addedBy: null,
        },
      });
      const res = await addItem({ name, quantity, storeId: chosen });
      if (res.duplicate) setMessage(`${name} staat al op de lijst.`);
    });
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    add(String(fd.get("name") ?? "").trim(), String(fd.get("quantity") ?? "").trim(), String(fd.get("storeId") ?? "auto"));
    e.currentTarget.reset();
    inputRef.current?.focus();
  }

  const toggle = (item: Item) =>
    canWrite &&
    startTransition(async () => {
      applyOptimistic({ type: "toggle", id: item.id, checked: !item.checked });
      await toggleItem(item.id, !item.checked);
    });

  return (
    <div className="space-y-6">
      {canWrite && (
        <div className="card space-y-3">
          <form onSubmit={onSubmit} className="flex flex-wrap gap-2 sm:flex-nowrap">
            <input
              ref={inputRef}
              name="name"
              list="shopping-history"
              className="input basis-full sm:flex-1 sm:basis-auto"
              placeholder="Wat moet er in huis?"
              autoComplete="off"
              required
            />
            <input name="quantity" className="input flex-1 sm:w-28 sm:flex-none" placeholder="Aantal" autoComplete="off" />
            {stores.length > 0 && (
              <select
                name="storeId"
                key={filter}
                defaultValue={filter === "" ? "auto" : filter}
                className="input flex-1 sm:w-40 sm:flex-none"
                aria-label="Winkel"
              >
                <option value="auto">Vorige winkel</option>
                <option value="none">Geen winkel</option>
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
            <button className="btn-primary" type="submit">
              Toevoegen
            </button>
            <datalist id="shopping-history">
              {history.map((h) => (
                <option key={h} value={h} />
              ))}
            </datalist>
          </form>
          {message && <p className="text-sm text-amber-700">{message}</p>}
          {quick.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <span className="py-1 text-sm text-slate-500">Vaak gekocht:</span>
              {quick.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => add(name, undefined, filter && filter !== "none" ? filter : undefined)}
                  className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-sm hover:border-indigo-300 hover:bg-indigo-50"
                >
                  + {name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {stores.length > 0 && openAll.length > 0 && (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter per winkel">
          {[{ id: "", name: "Alle winkels", n: openAll.length }, ...stores.map((s) => ({ ...s, n: countFor(s.id) })), { id: "none", name: "Zonder winkel", n: countFor("none") }]
            .filter((f) => f.id === "" || f.n > 0 || f.id === filter)
            .map((f) => (
              <button
                key={f.id || "all"}
                type="button"
                role="tab"
                aria-selected={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={`rounded-full px-3 py-1 text-sm ${
                  filter === f.id ? "bg-indigo-600 text-on-primary" : "border border-slate-200 bg-white text-slate-700 hover:border-indigo-300"
                }`}
              >
                {f.name} <span className="opacity-70">{f.n}</span>
              </button>
            ))}
        </div>
      )}

      {open.length === 0 && (
        <p className="text-slate-500">{openAll.length === 0 ? "De lijst is leeg. 🎉" : "Niets voor deze winkel."}</p>
      )}

      {CATEGORIES.map((cat) => {
        const list = open.filter((i) => i.category === cat.id || (cat.id === "andere" && !CATEGORIES.some((c) => c.id === i.category)));
        if (!list.length) return null;
        return (
          <section key={cat.id}>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
              {cat.icon} {cat.label}
            </h2>
            <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
              {list.map((item) =>
                editing === item.id ? (
                  <EditRow key={item.id} item={item} stores={stores} onDone={() => setEditing(null)} />
                ) : (
                  <Row
                    key={item.id}
                    item={item}
                    canWrite={canWrite}
                    showStore={filter === ""}
                    onToggle={() => toggle(item)}
                    onEdit={() => setEditing(item.id)}
                  />
                ),
              )}
            </ul>
          </section>
        );
      })}

      {done.length > 0 && (
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">✓ In het mandje ({done.length})</h2>
            {canWrite && (
              <button
                className="text-sm text-indigo-600 hover:underline"
                onClick={() => startTransition(() => clearChecked())}
                disabled={pending}
              >
                Afgevinkte wissen
              </button>
            )}
          </div>
          <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white opacity-70">
            {done.map((item) => (
              <Row
                key={item.id}
                item={item}
                canWrite={canWrite}
                onToggle={() => toggle(item)}
                onDelete={() =>
                  startTransition(async () => {
                    applyOptimistic({ type: "delete", id: item.id });
                    await deleteItem(item.id);
                  })
                }
              />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Row({
  item,
  canWrite,
  showStore,
  onToggle,
  onEdit,
  onDelete,
}: {
  item: Item;
  canWrite: boolean;
  showStore?: boolean;
  onToggle: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <button
        type="button"
        onClick={onToggle}
        disabled={!canWrite}
        aria-label={item.checked ? `${item.name} terugzetten` : `${item.name} afvinken`}
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 ${
          item.checked ? "border-green-500 bg-green-500 text-snow" : "border-slate-300"
        }`}
      >
        {item.checked && "✓"}
      </button>
      <button type="button" onClick={onToggle} disabled={!canWrite} className="flex-1 text-left">
        <span className={item.checked ? "line-through" : ""}>{item.name}</span>
        {item.quantity && <span className="ml-2 text-sm text-slate-500">{item.quantity}</span>}
        {showStore && item.store && (
          <span className="ml-2 rounded-full bg-sky-50 px-2 py-0.5 text-xs text-sky-700">{item.store}</span>
        )}
        {item.addedBy && !item.checked && <span className="ml-2 text-xs text-slate-400">· {item.addedBy}</span>}
      </button>
      {canWrite && onEdit && !item.id.startsWith("tmp-") && (
        <button type="button" onClick={onEdit} className="px-2 text-slate-400 hover:text-slate-700" aria-label="Bewerken">
          ✎
        </button>
      )}
      {canWrite && onDelete && (
        <button type="button" onClick={onDelete} className="px-2 text-slate-400 hover:text-red-600" aria-label="Verwijderen">
          ✕
        </button>
      )}
    </li>
  );
}

function EditRow({ item, stores, onDone }: { item: Item; stores: Store[]; onDone: () => void }) {
  const [pending, startTransition] = useTransition();
  return (
    <li className="px-4 py-3">
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          startTransition(async () => {
            await updateItem(item.id, {
              name: String(fd.get("name")),
              quantity: String(fd.get("quantity") ?? ""),
              category: String(fd.get("category")),
              storeId: String(fd.get("storeId") ?? "") || null,
            });
            onDone();
          });
        }}
      >
        <input name="name" defaultValue={item.name} className="input min-w-40 flex-1" required />
        <input name="quantity" defaultValue={item.quantity ?? ""} className="input w-24" placeholder="Aantal" />
        <select name="category" defaultValue={item.category} className="input w-auto">
          {CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.icon} {c.label}
            </option>
          ))}
        </select>
        <select name="storeId" defaultValue={item.storeId ?? ""} className="input w-auto" aria-label="Winkel">
          <option value="">Geen winkel</option>
          {stores.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
          {item.storeId && !stores.some((s) => s.id === item.storeId) && <option value={item.storeId}>{item.store}</option>}
        </select>
        <button className="btn-primary" disabled={pending}>
          Opslaan
        </button>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => startTransition(async () => { await deleteItem(item.id); onDone(); })}
        >
          Verwijderen
        </button>
        <button type="button" className="px-2 text-sm text-slate-500" onClick={onDone}>
          Annuleren
        </button>
      </form>
    </li>
  );
}
