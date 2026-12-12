import { redirect } from "next/navigation";
import { ActionForm, Field } from "@/components/action-form";
import { hasAnyUser, login } from "@/app/actions/auth";
import { getCurrentUser } from "@/lib/auth";

export const metadata = { title: "Aanmelden" };

export default async function LoginPage() {
  if (!(await hasAnyUser())) redirect("/setup");
  if (await getCurrentUser()) redirect("/");
  return (
    <ActionForm action={login} submitLabel="Aanmelden" className="space-y-4 [&>button]:w-full">
      <Field label="E-mailadres">
        <input className="input" name="email" type="email" autoComplete="username" required />
      </Field>
      <Field label="Wachtwoord">
        <input className="input" name="password" type="password" autoComplete="current-password" required />
      </Field>
    </ActionForm>
  );
}
