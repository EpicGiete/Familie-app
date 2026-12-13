"use server";

import { revalidatePath } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import * as z from "zod";
import { db } from "@/db";
import { shoppingHistory, shoppingItems } from "@/db/schema";
import { requireAccess } from "@/lib/auth";
import { notifyChange } from "@/lib/live";
import { guessCategory, isCategory } from "@/lib/shopping";

async function changed() {
  revalidatePath("/boodschappen");
  await notifyChange("shopping");
}

const AddSchema = z.object({
  name: z.string().trim().min(1).max(100),
  quantity: z.string().trim().max(40).optional(),
  category: z.string().optional(),
  storeId: z.union([z.uuid(), z.literal(""), z.null()]).optional(),
});

export async function addItem(input: { name: string; quantity?: string; category?: string; storeId?: string | null }) {
  const me = await requireAccess("shopping", "write");
  const data = AddSchema.parse(input);
  const key = data.name.toLowerCase();

  // Staat het al open op de lijst? Dan niet dubbel toevoegen.
  const [open] = await db
    .select({ id: shoppingItems.id })
    .from(shoppingItems)
    .where(and(sql`lower(${shoppingItems.name}) = ${key}`, eq(shoppingItems.checked, false)));
  if (open) return { duplicate: true };

  const [known] = await db.select().from(shoppingHistory).where(eq(shoppingHistory.key, key));
  const category =
    data.category && isCategory(data.category) ? data.category : (known?.category ?? guessCategory(data.name));

  // Geen winkel gekozen: de winkel van de vorige keer.
  const storeId = data.storeId === undefined ? (known?.storeId ?? null) : data.storeId || null;
  await db.insert(shoppingItems).values({
    name: data.name,
    quantity: data.quantity || null,
    category,
    storeId,
    addedBy: me.id,
  });
  await db
    .insert(shoppingHistory)
    .values({ key, name: data.name, category, storeId })
    .onConflictDoUpdate({
      target: shoppingHistory.key,
      set: {
        name: data.name,
        category,
        storeId,
        timesAdded: sql`${shoppingHistory.timesAdded} + 1`,
        lastAddedAt: new Date(),
      },
    });
  await changed();
  return { duplicate: false };
}

export async function toggleItem(id: string, checked: boolean) {
  await requireAccess("shopping", "write");
  await db
    .update(shoppingItems)
    .set({ checked, checkedAt: checked ? new Date() : null })
    .where(eq(shoppingItems.id, z.uuid().parse(id)));
  await changed();
}

export async function updateItem(id: string, input: { name: string; quantity?: string; category: string; storeId?: string | null }) {
  await requireAccess("shopping", "write");
  const data = AddSchema.parse(input);
  const category = data.category && isCategory(data.category) ? data.category : "andere";
  await db
    .update(shoppingItems)
    .set({ name: data.name, quantity: data.quantity || null, category, storeId: data.storeId || null })
    .where(eq(shoppingItems.id, z.uuid().parse(id)));
  // Categorie en winkel onthouden voor de volgende keer.
  await db
    .update(shoppingHistory)
    .set({ category, storeId: data.storeId || null })
    .where(eq(shoppingHistory.key, data.name.toLowerCase()));
  await changed();
}

export async function deleteItem(id: string) {
  await requireAccess("shopping", "write");
  await db.delete(shoppingItems).where(eq(shoppingItems.id, z.uuid().parse(id)));
  await changed();
}

export async function clearChecked() {
  await requireAccess("shopping", "write");
  await db.delete(shoppingItems).where(eq(shoppingItems.checked, true));
  await changed();
}
