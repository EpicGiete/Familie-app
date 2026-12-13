import path from "node:path";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { categoryRules, financeCategories, rolePermissions, stores } from "./schema";
import { DEFAULT_CATEGORIES, DEFAULT_STORES } from "../lib/finance-defaults";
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

    // Financiën: standaardcategorieën, bekende winkels en hun regels (alleen als ze nog niet bestaan).
    await db
      .insert(financeCategories)
      .values(DEFAULT_CATEGORIES.map((c, i) => ({ ...c, sort: i * 10 })))
      .onConflictDoNothing();
    for (const [name, key, categoryId] of DEFAULT_STORES) {
      const forShopping = categoryId === "boodschappen" || ["kruidvat", "action", "hema", "apotheek"].includes(key);
      const [store] = await db.insert(stores).values({ name, key, categoryId, forShopping }).onConflictDoNothing().returning();
      if (store) await db.insert(categoryRules).values({ pattern: key, categoryId, storeId: store.id }).onConflictDoNothing();
    }
    console.log("[startup] database klaar");
  } finally {
    await sql.end();
  }
}
