"use server";

import { redirect } from "next/navigation";
import { count, eq } from "drizzle-orm";
import * as z from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, destroySession } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/password";
import { PasswordSchema, type FormState } from "@/lib/validation";

const LoginSchema = z.object({
  email: z.email({ error: "Vul een geldig e-mailadres in." }).trim().toLowerCase(),
  password: z.string().min(1, { error: "Vul je wachtwoord in." }),
});

export async function login(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = LoginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const [user] = await db.select().from(users).where(eq(users.email, parsed.data.email)).limit(1);
  const valid = user && user.active && (await verifyPassword(parsed.data.password, user.passwordHash));
  if (!valid) return { error: "E-mailadres of wachtwoord klopt niet." };
  await createSession(user.id);
  redirect("/");
}

export async function logout() {
  await destroySession();
  redirect("/login");
}

const SetupSchema = z.object({
  name: z.string().trim().min(1, { error: "Vul je naam in." }),
  email: z.email({ error: "Vul een geldig e-mailadres in." }).trim().toLowerCase(),
  password: PasswordSchema,
});

export async function hasAnyUser() {
  const [{ n }] = await db.select({ n: count() }).from(users);
  return n > 0;
}

// Eerste opstart: het eerste account wordt altijd een ouder.
export async function setup(_: FormState, formData: FormData): Promise<FormState> {
  if (await hasAnyUser()) redirect("/login");
  const parsed = SetupSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const [user] = await db
    .insert(users)
    .values({
      name: parsed.data.name,
      email: parsed.data.email,
      passwordHash: await hashPassword(parsed.data.password),
      role: "parent",
    })
    .returning();
  await createSession(user.id);
  redirect("/");
}
