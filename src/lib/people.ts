import "server-only";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";

/** Actieve gebruikers, om afspraken aan toe te wijzen. */
export async function getPeople() {
  return db
    .select({ id: users.id, name: users.name, color: users.color })
    .from(users)
    .where(eq(users.active, true))
    .orderBy(asc(users.role), asc(users.name));
}
