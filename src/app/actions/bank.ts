"use server";

import { randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import * as z from "zod";
import { db } from "@/db";
import { bankAccounts, bankConnections } from "@/db/schema";
import { requireAccess } from "@/lib/auth";
import { isConfigured, startAuthorization, syncConnection } from "@/lib/enable-banking";

export async function connectBank() {
  await requireAccess("settings", "write");
  if (!isConfigured()) redirect("/financien/bank?fout=niet-ingesteld");
  const h = await headers();
  const base = process.env.PUBLIC_URL ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const state = randomBytes(16).toString("hex");
  (await cookies()).set("bank_state", state, { httpOnly: true, sameSite: "lax", maxAge: 900, path: "/" });
  let url: string;
  try {
    url = await startAuthorization(`${base}/api/bank/callback`, state);
  } catch (err) {
    redirect(`/financien/bank?fout=${encodeURIComponent(err instanceof Error ? err.message : "onbekend")}`);
  }
  redirect(url);
}

export async function syncBankNow(formData: FormData) {
  await requireAccess("finance", "write");
  await syncConnection(z.uuid().parse(formData.get("id")));
  revalidatePath("/financien", "layout");
}

export async function removeConnection(formData: FormData) {
  await requireAccess("settings", "write");
  const id = z.uuid().parse(formData.get("id"));
  // Rekeningen en verrichtingen blijven bewaard, alleen de automatische koppeling stopt.
  await db.update(bankAccounts).set({ connectionId: null, source: "csv" }).where(eq(bankAccounts.connectionId, id));
  await db.delete(bankConnections).where(eq(bankConnections.id, id));
  revalidatePath("/financien", "layout");
}
