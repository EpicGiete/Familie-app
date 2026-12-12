import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { hasAccess } from "@/lib/permissions";
import { MODULES, roleLabel } from "@/lib/modules";

export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const user = await requireUser();
  const params = await searchParams;
  const modules = MODULES.filter((m) => m.id !== "settings" && hasAccess(user.permissions, m.id, "read"));
  const hour = Number(new Intl.DateTimeFormat("nl-BE", { hour: "numeric", timeZone: "Europe/Brussels" }).format(new Date()));
  const greeting = hour < 12 ? "Goeiemorgen" : hour < 18 ? "Goeiemiddag" : "Goeieavond";
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">
          {greeting}, {user.name}
        </h1>
        <p className="text-slate-500">Aangemeld als {roleLabel(user.role).toLowerCase()}</p>
      </div>
      {params["geen-toegang"] !== undefined && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Je hebt geen toegang tot dat onderdeel. Vraag het aan een ouder.
        </p>
      )}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {modules.map((m) => (
          <Link key={m.id} href={m.href} className="card flex flex-col items-start gap-2 hover:border-indigo-300">
            <span className="text-3xl">{m.icon}</span>
            <span className="font-medium">{m.label}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
