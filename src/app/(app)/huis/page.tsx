import Link from "next/link";
import { HomeView } from "@/components/home/home-view";
import { requireAccess } from "@/lib/auth";
import { getHomeState } from "@/lib/home";
import { hasAccess } from "@/lib/permissions";

export const metadata = { title: "Huis" };

export default async function Page() {
  const user = await requireAccess("home", "read");
  const state = await getHomeState();
  const canManage = hasAccess(user.permissions, "settings", "write");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold">Huis</h1>
          <p className="text-sm text-slate-500">
            Bron: {state.provider}
            {state.provider === "Simulator" && " (voorbeeldhuis tot de verhuis)"}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/muur" className="btn-secondary">
            🖥️ Muurscherm
          </Link>
          {canManage && (
            <Link href="/instellingen/huis" className="btn-secondary">
              ⚙️ Toestellen
            </Link>
          )}
        </div>
      </div>
      <HomeView initial={state} canWrite={hasAccess(user.permissions, "home", "write")} />
    </div>
  );
}
