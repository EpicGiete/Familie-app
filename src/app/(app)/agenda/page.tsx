import { ComingSoon } from "@/components/coming-soon";
import { requireAccess } from "@/lib/auth";
import { hasAccess } from "@/lib/permissions";

export const metadata = { title: "Agenda" };

export default async function Page() {
  const user = await requireAccess("calendar", "read");
  return <ComingSoon title="Agenda" step="stap 2" canWrite={hasAccess(user.permissions, "calendar", "write")} />;
}
