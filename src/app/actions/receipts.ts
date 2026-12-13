"use server";

import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import * as z from "zod";
import { db } from "@/db";
import { receiptLines, receipts, shoppingItems } from "@/db/schema";
import { requireAccess, requireUser } from "@/lib/auth";
import { hasAccess } from "@/lib/permissions";
import { findOrCreateStore, matchReceipts } from "@/lib/finance";
import { notifyChange } from "@/lib/live";
import { readReceipt } from "@/lib/receipt-reader";
import { todayLocal } from "@/lib/time";

export type ReceiptResult =
  | { ok: true; id: string; store: string; totalCents: number; checked: string[]; lines: number; linkedToBank: boolean }
  | { ok: false; error: string };

const dataDir = () => process.env.DATA_DIR ?? path.join(process.cwd(), "data");

/** Foto van een kasticket verwerken: lezen, boodschappen afvinken en als uitgave bewaren. */
export async function processReceipt(formData: FormData): Promise<ReceiptResult> {
  const me = await requireUser();
  // Afvinken mag wie de boodschappenlijst mag wijzigen; het ticket bewaren vraagt schrijfrechten op financiën.
  const canShop = hasAccess(me.permissions, "shopping", "write");
  const canFinance = hasAccess(me.permissions, "finance", "write");
  if (!canShop && !canFinance) return { ok: false, error: "Je hebt geen rechten om kasticketten toe te voegen." };

  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Geen foto ontvangen." };
  const mediaType = (["image/jpeg", "image/png", "image/webp"] as const).find((t) => t === file.type);
  if (!mediaType) return { ok: false, error: "Gebruik een JPG-, PNG- of WebP-foto." };
  const image = Buffer.from(await file.arrayBuffer());

  const open = await db
    .select({ id: shoppingItems.id, name: shoppingItems.name })
    .from(shoppingItems)
    .where(eq(shoppingItems.checked, false));

  let data;
  try {
    data = await readReceipt(image, mediaType, open.map((i) => i.name));
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Het ticket kon niet gelezen worden." };
  }
  if (!data.is_receipt) return { ok: false, error: "Dit lijkt geen (leesbaar) kasticket. Probeer een scherpere foto, recht van boven." };

  // Boodschappen afvinken die op het ticket staan.
  const matchedNames = new Set(data.lines.map((l) => l.matched_item?.toLowerCase()).filter(Boolean));
  const toCheck = open.filter((i) => matchedNames.has(i.name.toLowerCase()));
  if (canShop && toCheck.length) {
    await db
      .update(shoppingItems)
      .set({ checked: true, checkedAt: new Date() })
      .where(and(inArray(shoppingItems.id, toCheck.map((i) => i.id)), eq(shoppingItems.checked, false)));
    await notifyChange("shopping");
    revalidatePath("/boodschappen");
  }

  if (!canFinance) {
    return { ok: true, id: "", store: data.store_name, totalCents: Math.round(data.total * 100), checked: toCheck.map((i) => i.name), lines: data.lines.length, linkedToBank: false };
  }

  const store = await findOrCreateStore(data.store_name.trim() || "Onbekende winkel");
  const purchasedOn = data.purchase_date && /^\d{4}-\d{2}-\d{2}$/.test(data.purchase_date) ? data.purchase_date : todayLocal();
  const [receipt] = await db
    .insert(receipts)
    .values({
      storeId: store.id,
      purchasedOn,
      totalCents: Math.round(data.total * 100),
      status: "done",
      raw: data,
      createdBy: me.id,
    })
    .returning();

  const dir = path.join(dataDir(), "receipts");
  await mkdir(dir, { recursive: true });
  const ext = mediaType.split("/")[1].replace("jpeg", "jpg");
  const imagePath = path.join("receipts", `${receipt.id}.${ext}`);
  await writeFile(path.join(dataDir(), imagePath), image);
  await db.update(receipts).set({ imagePath }).where(eq(receipts.id, receipt.id));

  if (data.lines.length) {
    await db.insert(receiptLines).values(
      data.lines.map((l) => ({
        receiptId: receipt.id,
        description: l.description,
        quantity: l.quantity,
        amountCents: Math.round(l.amount * 100),
        shoppingCategory: l.category,
        matchedItem: l.matched_item,
      })),
    );
  }
  await matchReceipts();
  const [after] = await db.select({ tx: receipts.transactionId }).from(receipts).where(eq(receipts.id, receipt.id));
  revalidatePath("/financien", "layout");
  return {
    ok: true,
    id: receipt.id,
    store: store.name,
    totalCents: receipt.totalCents ?? 0,
    checked: toCheck.map((i) => i.name),
    lines: data.lines.length,
    linkedToBank: !!after?.tx,
  };
}

const EditSchema = z.object({
  id: z.uuid(),
  store: z.string().trim().min(1).max(80),
  purchasedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  total: z.string().transform((v) => Math.round(Number(v.replace(",", ".")) * 100)).pipe(z.number().int().positive()),
});

export async function updateReceipt(formData: FormData) {
  await requireAccess("finance", "write");
  const d = EditSchema.parse(Object.fromEntries(formData));
  const store = await findOrCreateStore(d.store);
  await db
    .update(receipts)
    .set({ storeId: store.id, purchasedOn: d.purchasedOn, totalCents: d.total, transactionId: null })
    .where(eq(receipts.id, d.id));
  await matchReceipts();
  revalidatePath("/financien", "layout");
}

export async function deleteReceipt(formData: FormData) {
  await requireAccess("finance", "write");
  const id = z.uuid().parse(formData.get("id"));
  const [r] = await db.select().from(receipts).where(eq(receipts.id, id));
  if (!r) return;
  await db.delete(receipts).where(eq(receipts.id, id));
  if (r.imagePath) await unlink(path.join(dataDir(), r.imagePath)).catch(() => {});
  revalidatePath("/financien", "layout");
}
