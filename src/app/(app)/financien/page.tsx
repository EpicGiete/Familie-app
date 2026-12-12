import { ComingSoon } from "@/components/coming-soon";
import { requireAccess } from "@/lib/auth";
import { hasAccess } from "@/lib/permissions";

export const metadata = { title: "Financiën" };

export default async function Page() {
  const user = await requireAccess("finance", "read");
  return <ComingSoon title="Financiën" step="stap 3" canWrite={hasAccess(user.permissions, "finance", "write")} />;
}
