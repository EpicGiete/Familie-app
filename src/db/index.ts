import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

// Tijdens 'next build' is er geen database; de verbinding wordt pas gelegd bij de eerste query.
const url = process.env.DATABASE_URL ?? "postgres://familie:familie@localhost:5432/familie";

// Eén verbinding hergebruiken, ook bij hot reload in development.
const globalForDb = globalThis as unknown as { sql?: ReturnType<typeof postgres> };
const sql = globalForDb.sql ?? postgres(url, { max: 10 });
if (process.env.NODE_ENV !== "production") globalForDb.sql = sql;

export const db = drizzle(sql, { schema });
