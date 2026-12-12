// Alles hangt af van de aangemelde gebruiker: nooit vooraf renderen.
export const dynamic = "force-dynamic";

import { Nav, type NavItem } from "@/components/nav";
import { requireUser } from "@/lib/auth";
import { hasAccess } from "@/lib/permissions";
import { MODULES } from "@/lib/modules";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const items: NavItem[] = [
    { href: "/", label: "Overzicht", icon: "🏡" },
    ...MODULES.filter((m) => m.id !== "settings" && hasAccess(user.permissions, m.id, "read")).map((m) => ({
      href: m.href,
      label: m.label,
      short: "short" in m ? m.short : undefined,
      icon: m.icon,
    })),
    { href: "/instellingen", label: "Instellingen", icon: "⚙️" },
  ];
  return (
    <div className="flex min-h-dvh">
      <Nav items={items} />
      <main className="mx-auto w-full max-w-5xl flex-1 p-4 pb-24 md:p-8">{children}</main>
    </div>
  );
}
