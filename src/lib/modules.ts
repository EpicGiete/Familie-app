// Gedeelde definities, bruikbaar in server- en clientcode.
import type { AccessLevel, Role } from "@/db/schema";

export const ROLES: { id: Role; label: string; description: string }[] = [
  { id: "parent", label: "Ouder", description: "Volledige toegang en beheer van de app" },
  { id: "child", label: "Kind", description: "Beperkte gebruikersrechten" },
  { id: "external", label: "Extern", description: "Voorlopig alleen lezen" },
];

export const MODULES = [
  { id: "calendar", label: "Agenda", href: "/agenda", icon: "📅" },
  { id: "shopping", label: "Boodschappen", href: "/boodschappen", icon: "🛒" },
  { id: "finance", label: "Financiën", href: "/financien", icon: "💶" },
  { id: "home", label: "Huis & domotica", short: "Huis", href: "/huis", icon: "🏠" },
  { id: "settings", label: "Instellingen beheren", href: "/instellingen/gebruikers", icon: "⚙️" },
] as const;

export type ModuleId = (typeof MODULES)[number]["id"];

export const LEVELS: { id: AccessLevel; label: string }[] = [
  { id: "none", label: "Geen toegang" },
  { id: "read", label: "Lezen" },
  { id: "write", label: "Lezen en wijzigen" },
];

export const LEVEL_RANK: Record<AccessLevel, number> = { none: 0, read: 1, write: 2 };

// Startwaarden bij de eerste opstart. Daarna aanpasbaar in Instellingen.
export const DEFAULT_PERMISSIONS: Record<Role, Record<ModuleId, AccessLevel>> = {
  parent: { calendar: "write", shopping: "write", finance: "write", home: "write", settings: "write" },
  child: { calendar: "write", shopping: "write", finance: "none", home: "read", settings: "none" },
  external: { calendar: "read", shopping: "read", finance: "none", home: "none", settings: "none" },
};

// Ouders behouden altijd volledige rechten, zodat niemand zichzelf kan buitensluiten.
export const LOCKED_ROLE: Role = "parent";

export const roleLabel = (role: Role) => ROLES.find((r) => r.id === role)?.label ?? role;
