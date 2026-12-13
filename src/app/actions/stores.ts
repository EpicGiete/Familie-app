"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import * as z from "zod";
import { db } from "@/db";
import { stores } from "@/db/schema";
import { requireAccess } from "@/lib/auth";
import { findOrCreateStore } from "@/lib/finance";
import type { FormState } from "@/lib/validation";

const StoreSchema = z.object({
  name: z.string().trim().min(1, { error: "Geef de winkel een naam." }).max(60),
  categoryId: z.string().min(1),
  forShopping: z.boolean(),
});

function changed() {
  revalidatePath("/instellingen/winkels");
  revalidatePath("/boodschappen");
  revalidatePath("/financien", "layout");
}

export async function createStore(_: FormState, formData: FormData): Promise<FormState> {
  await requireAccess("settings", "write");
  const parsed = StoreSchema.safeParse({
    name: formData.get("name"),
    categoryId: formData.get("categoryId"),
    forShopping: formData.get("forShopping") === "on",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const store = await findOrCreateStore(parsed.data.name, parsed.data.categoryId);
  await db
    .update(stores)
    .set({ categoryId: parsed.data.categoryId, forShopping: parsed.data.forShopping })
    .where(eq(stores.id, store.id));
  changed();
  return { ok: `${store.name} toegevoegd.` };
}

export async function updateStore(formData: FormData) {
  await requireAccess("settings", "write");
  const id = z.uuid().parse(formData.get("id"));
  const data = StoreSchema.parse({
    name: formData.get("name"),
    categoryId: formData.get("categoryId"),
    forShopping: formData.get("forShopping") === "on",
  });
  await db.update(stores).set(data).where(eq(stores.id, id));
  changed();
}

export async function toggleShoppingStore(id: string, forShopping: boolean) {
  await requireAccess("settings", "write");
  await db.update(stores).set({ forShopping }).where(eq(stores.id, z.uuid().parse(id)));
  changed();
}

export async function deleteStore(formData: FormData) {
  await requireAccess("settings", "write");
  // Verrichtingen, tickets en boodschappen blijven bestaan, alleen zonder winkel.
  await db.delete(stores).where(eq(stores.id, z.uuid().parse(formData.get("id"))));
  changed();
}
