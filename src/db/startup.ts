import path from "node:path";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { rolePermissions } from "./schema";
import { DEFAULT_PERMISSIONS } from "../lib/modules";

export async function runStartupTasks() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("[startup] DATABASE_URL ontbreekt, database niet bijgewerkt");
    return;
  }
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    const db = drizzle(sql);
    await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
    const rows = Object.entries(DEFAULT_PERMISSIONS).flatMap(([role, mods]) =>
      Object.entries(mods).map(([module, level]) => ({
        role: role as keyof typeof DEFAULT_PERMISSIONS,
        module,
        level,
      })),
    );
    await db.insert(rolePermissions).values(rows).onConflictDoNothing();
    console.log("[startup] database klaar");
  } finally {
    await sql.end();
  }
}
