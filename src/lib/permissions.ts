import "server-only";
import { cache } from "react";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { rolePermissions, type AccessLevel, type Role } from "@/db/schema";
import { DEFAULT_PERMISSIONS, LEVEL_RANK, LOCKED_ROLE, MODULES, type ModuleId } from "./modules";

export type PermissionMap = Record<ModuleId, AccessLevel>;

export const getPermissionsForRole = cache(async (role: Role): Promise<PermissionMap> => {
  const result = { ...DEFAULT_PERMISSIONS[role] };
  if (role === LOCKED_ROLE) return result;
  const rows = await db.select().from(rolePermissions).where(eq(rolePermissions.role, role));
  for (const row of rows) {
    if (MODULES.some((m) => m.id === row.module)) result[row.module as ModuleId] = row.level;
  }
  return result;
});

export async function getAllPermissions(): Promise<Record<Role, PermissionMap>> {
  return {
    parent: await getPermissionsForRole("parent"),
    child: await getPermissionsForRole("child"),
    external: await getPermissionsForRole("external"),
  };
}

export function hasAccess(perms: PermissionMap, module: ModuleId, needed: AccessLevel) {
  return LEVEL_RANK[perms[module]] >= LEVEL_RANK[needed];
}
