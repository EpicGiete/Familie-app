"use server";

import { revalidatePath } from "next/cache";
import { and, count, eq, ne } from "drizzle-orm";
import * as z from "zod";
import { db } from "@/db";
import { rolePermissions, roleEnum, accessLevelEnum, sessions, users } from "@/db/schema";
import { requireAccess, requireUser } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/password";
import { LOCKED_ROLE, MODULES } from "@/lib/modules";
import { PasswordSchema, type FormState } from "@/lib/validation";

const firstError = (e: z.ZodError) => e.issues[0].message;

const UserSchema = z.object({
  name: z.string().trim().min(1, { error: "Vul een naam in." }),
  email: z.email({ error: "Vul een geldig e-mailadres in." }).trim().toLowerCase(),
  role: z.enum(roleEnum.enumValues),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#4f46e5"),
});

export async function createUser(_: FormState, formData: FormData): Promise<FormState> {
  await requireAccess("settings", "write");
  const parsed = UserSchema.extend({ password: PasswordSchema }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { password, ...data } = parsed.data;
  const exists = await db.select({ id: users.id }).from(users).where(eq(users.email, data.email));
  if (exists.length) return { error: "Er bestaat al een account met dit e-mailadres." };
  await db.insert(users).values({ ...data, passwordHash: await hashPassword(password) });
  revalidatePath("/instellingen/gebruikers");
  return { ok: `Account voor ${data.name} aangemaakt.` };
}

async function otherActiveParents(userId: string) {
  const [{ n }] = await db
    .select({ n: count() })
    .from(users)
    .where(and(eq(users.role, "parent"), eq(users.active, true), ne(users.id, userId)));
  return n;
}

export async function updateUser(_: FormState, formData: FormData): Promise<FormState> {
  await requireAccess("settings", "write");
  const id = z.uuid().parse(formData.get("id"));
  const parsed = UserSchema.extend({ active: z.coerce.boolean() }).safeParse({
    ...Object.fromEntries(formData),
    active: formData.get("active") === "on",
  });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const [current] = await db.select().from(users).where(eq(users.id, id));
  if (!current) return { error: "Gebruiker niet gevonden." };
  const losesParent = current.role === "parent" && (parsed.data.role !== "parent" || !parsed.data.active);
  if (losesParent && (await otherActiveParents(id)) === 0)
    return { error: "Er moet altijd minstens één actieve ouder overblijven." };
  const clash = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.email, parsed.data.email), ne(users.id, id)));
  if (clash.length) return { error: "Er bestaat al een account met dit e-mailadres." };
  await db.update(users).set(parsed.data).where(eq(users.id, id));
  // Rol gewijzigd of gedeactiveerd: bestaande sessies stoppen.
  if (current.role !== parsed.data.role || !parsed.data.active)
    await db.delete(sessions).where(eq(sessions.userId, id));
  revalidatePath("/instellingen/gebruikers");
  return { ok: "Wijzigingen opgeslagen." };
}

export async function resetPassword(_: FormState, formData: FormData): Promise<FormState> {
  await requireAccess("settings", "write");
  const id = z.uuid().parse(formData.get("id"));
  const parsed = PasswordSchema.safeParse(formData.get("password"));
  if (!parsed.success) return { error: firstError(parsed.error) };
  await db.update(users).set({ passwordHash: await hashPassword(parsed.data) }).where(eq(users.id, id));
  await db.delete(sessions).where(eq(sessions.userId, id));
  return { ok: "Nieuw wachtwoord ingesteld." };
}

export async function updatePermissions(_: FormState, formData: FormData): Promise<FormState> {
  await requireAccess("settings", "write");
  const level = z.enum(accessLevelEnum.enumValues);
  for (const role of roleEnum.enumValues) {
    if (role === LOCKED_ROLE) continue;
    for (const mod of MODULES) {
      const value = level.safeParse(formData.get(`${role}:${mod.id}`));
      if (!value.success) continue;
      await db
        .insert(rolePermissions)
        .values({ role, module: mod.id, level: value.data })
        .onConflictDoUpdate({
          target: [rolePermissions.role, rolePermissions.module],
          set: { level: value.data },
        });
    }
  }
  revalidatePath("/", "layout");
  return { ok: "Toegangsrechten opgeslagen." };
}

export async function changeOwnPassword(_: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser();
  const [row] = await db.select().from(users).where(eq(users.id, me.id));
  if (!(await verifyPassword(String(formData.get("current") ?? ""), row.passwordHash)))
    return { error: "Je huidige wachtwoord klopt niet." };
  const parsed = PasswordSchema.safeParse(formData.get("password"));
  if (!parsed.success) return { error: firstError(parsed.error) };
  await db.update(users).set({ passwordHash: await hashPassword(parsed.data) }).where(eq(users.id, me.id));
  return { ok: "Je wachtwoord is gewijzigd." };
}
