import { ComingSoon } from "@/components/coming-soon";
import { requireAccess } from "@/lib/auth";
import { hasAccess } from "@/lib/permissions";

export const metadata = { title: "Boodschappen" };

export default async function Page() {
  const user = await requireAccess("shopping", "read");
  return <ComingSoon title="Boodschappen" step="stap 2" canWrite={hasAccess(user.permissions, "shopping", "write")} />;
}
