"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import * as z from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { hasAccess } from "@/lib/permissions";
import { saveThemePrefs } from "@/lib/appearance";
import { THEME_IDS, THEME_MODE_IDS } from "@/lib/themes";
import type { FormState } from "@/lib/validation";

const PrefsSchema = z.object({
  userId: z.uuid(),
  mode: z.enum(THEME_MODE_IDS, { error: "Kies hoe het thema moet wisselen." }),
  light: z.enum(THEME_IDS),
  dark: z.enum(THEME_IDS),
  fixed: z.enum(THEME_IDS),
});

export async function updateThemePrefs(_: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
  const parsed = PrefsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { userId, ...prefs } = parsed.data;
  // Je eigen weergave mag je altijd kiezen; die van een ander account alleen met beheerrechten.
  if (userId !== me.id && !hasAccess(me.permissions, "settings", "write"))
    return { error: "Je kan alleen je eigen weergave aanpassen." };
  const [target] = await db.select({ name: users.name }).from(users).where(eq(users.id, userId));
  if (!target) return { error: "Gebruiker niet gevonden." };
  await saveThemePrefs(userId, prefs);
  revalidatePath("/", "layout");
  return { ok: userId === me.id ? "Je weergave is bewaard." : `Weergave van ${target.name} bewaard.` };
}
