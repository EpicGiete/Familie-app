import { readFile } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import * as z from "zod";
import { db } from "@/db";
import { receipts } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { hasAccess } from "@/lib/permissions";

export const dynamic = "force-dynamic";

/** Foto van een kasticket, alleen voor wie de financiën mag zien. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || !hasAccess(user.permissions, "finance", "read")) return new Response("Geen toegang", { status: 403 });
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return new Response("Niet gevonden", { status: 404 });
  const [r] = await db.select().from(receipts).where(eq(receipts.id, id.data));
  if (!r?.imagePath) return new Response("Niet gevonden", { status: 404 });
  const file = await readFile(path.join(process.env.DATA_DIR ?? path.join(process.cwd(), "data"), r.imagePath)).catch(() => null);
  if (!file) return new Response("Niet gevonden", { status: 404 });
  const type = r.imagePath.endsWith(".png") ? "image/png" : r.imagePath.endsWith(".webp") ? "image/webp" : "image/jpeg";
  return new Response(new Uint8Array(file), { headers: { "Content-Type": type, "Cache-Control": "private, max-age=86400" } });
}
