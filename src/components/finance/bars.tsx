import type { Slice } from "@/lib/finance-report";

export function Bars({ slices, total, color, format }: { slices: Slice[]; total: number; color: string; format: (c: number) => string }) {
  if (!slices.length) return <p className="text-sm text-slate-400">Nog geen gegevens deze maand.</p>;
  const max = Math.max(...slices.map((s) => s.cents));
  return (
    <ul className="space-y-2">
      {slices.map((s) => (
        <li key={s.key}>
          <div className="flex justify-between text-sm">
            <span>
              {s.icon && <span className="mr-1">{s.icon}</span>}
              {s.label}
            </span>
            <span className="tabular-nums text-slate-600">
              {format(s.cents)} <span className="text-xs text-slate-400">{total ? Math.round((s.cents / total) * 100) : 0}%</span>
            </span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-slate-100">
            <div className="h-2 rounded-full" style={{ width: `${(s.cents / max) * 100}%`, background: color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
