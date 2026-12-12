import { redirect } from "next/navigation";
import { ActionForm, Field } from "@/components/action-form";
import { hasAnyUser, setup } from "@/app/actions/auth";

export const metadata = { title: "Eerste opstart" };

export default async function SetupPage() {
  if (await hasAnyUser()) redirect("/login");
  return (
    <>
      <p className="mb-4 text-sm text-slate-600">
        Welkom! Maak het eerste account aan. Dit wordt een ouderaccount met volledige rechten. De andere
        gezinsleden voeg je daarna toe bij Instellingen.
      </p>
      <ActionForm action={setup} submitLabel="Account aanmaken" className="space-y-4 [&>button]:w-full">
        <Field label="Naam">
          <input className="input" name="name" required />
        </Field>
        <Field label="E-mailadres">
          <input className="input" name="email" type="email" autoComplete="username" required />
        </Field>
        <Field label="Wachtwoord (minstens 10 tekens)">
          <input className="input" name="password" type="password" autoComplete="new-password" minLength={10} required />
        </Field>
      </ActionForm>
    </>
  );
}
