import { ComingSoon } from "@/components/coming-soon";
import { requireAccess } from "@/lib/auth";
import { hasAccess } from "@/lib/permissions";

export const metadata = { title: "Huis & domotica" };

export default async function Page() {
  const user = await requireAccess("home", "read");
  return <ComingSoon title="Huis & domotica" step="stap 4" canWrite={hasAccess(user.permissions, "home", "write")} />;
}
