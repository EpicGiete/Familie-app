import * as z from "zod";

export type FormState = { error?: string; ok?: string } | undefined;

export const PasswordSchema = z
  .string()
  .min(10, { error: "Het wachtwoord moet minstens 10 tekens hebben." });
