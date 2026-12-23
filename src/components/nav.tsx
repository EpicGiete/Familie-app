"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavItem = { href: string; label: string; short?: string; icon: string };

export function Nav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  return (
    <>
      {/* Zijbalk op tablet, computer en muurscherm */}
      <nav className="hidden w-56 shrink-0 flex-col gap-1 border-r border-slate-200 bg-white p-3 md:flex">
        <div className="mb-4 px-3 pt-2 text-xl font-semibold">🏡 Familie</div>
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`flex items-center gap-3 rounded-lg px-3 py-2 ${
              isActive(item.href) ? "bg-indigo-50 font-medium text-indigo-700" : "text-slate-700 hover:bg-slate-100"
            }`}
          >
            <span>{item.icon}</span>
            {item.label}
          </Link>
        ))}
      </nav>
      {/* Onderbalk op telefoon */}
      <nav className="fixed inset-x-0 bottom-0 z-10 flex justify-around border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`flex flex-auto flex-col items-center whitespace-nowrap py-2 text-[11px] ${
              isActive(item.href) ? "text-indigo-700" : "text-slate-500"
            }`}
          >
            <span className="text-xl">{item.icon}</span>
            {item.short ?? item.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
