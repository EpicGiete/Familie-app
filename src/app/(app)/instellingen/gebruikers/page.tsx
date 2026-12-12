import { asc } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requireAccess } from "@/lib/auth";
import { ActionForm, Field } from "@/components/action-form";
import { createUser, resetPassword, updateUser } from "@/app/actions/settings";
import { ROLES, roleLabel } from "@/lib/modules";

export const metadata = { title: "Gebruikers" };

function RoleSelect({ value }: { value?: string }) {
  return (
    <select className="input" name="role" defaultValue={value ?? "child"}>
      {ROLES.map((r) => (
        <option key={r.id} value={r.id}>
          {r.label} – {r.description.toLowerCase()}
        </option>
      ))}
    </select>
  );
}

export default async function UsersPage() {
  const me = await requireAccess("settings", "write");
  const list = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      color: users.color,
      active: users.active,
    })
    .from(users)
    .orderBy(asc(users.role), asc(users.name));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Gebruikers</h1>
      <div className="space-y-3">
        {list.map((u) => (
          <details key={u.id} className="card group">
            <summary className="flex cursor-pointer list-none items-center gap-3">
              <span className="h-4 w-4 rounded-full" style={{ background: u.color }} />
              <span className="font-medium">{u.name}</span>
              {u.id === me.id && <span className="text-xs text-slate-400">(jij)</span>}
              <span className="ml-auto rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                {roleLabel(u.role)}
              </span>
              {!u.active && <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs text-red-700">uitgeschakeld</span>}
            </summary>
            <div className="mt-4 grid gap-6 border-t border-slate-100 pt-4 md:grid-cols-2">
              <ActionForm action={updateUser} submitLabel="Opslaan">
                <input type="hidden" name="id" value={u.id} />
                <Field label="Naam">
                  <input className="input" name="name" defaultValue={u.name} required />
                </Field>
                <Field label="E-mailadres">
                  <input className="input" name="email" type="email" defaultValue={u.email} required />
                </Field>
                <Field label="Rol">
                  <RoleSelect value={u.role} />
                </Field>
                <Field label="Kleur in de agenda">
                  <input className="h-10 w-16 rounded border border-slate-300" name="color" type="color" defaultValue={u.color} />
                </Field>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="active" defaultChecked={u.active} /> Account actief
                </label>
              </ActionForm>
              <ActionForm action={resetPassword} submitLabel="Wachtwoord instellen">
                <input type="hidden" name="id" value={u.id} />
                <Field label="Nieuw wachtwoord (minstens 10 tekens)">
                  <input className="input" name="password" type="password" autoComplete="new-password" minLength={10} required />
                </Field>
                <p className="text-xs text-slate-500">De gebruiker wordt daarna op alle toestellen afgemeld.</p>
              </ActionForm>
            </div>
          </details>
        ))}
      </div>

      <section className="card">
        <h2 className="mb-4 text-lg font-semibold">Nieuwe gebruiker</h2>
        <ActionForm action={createUser} submitLabel="Account aanmaken" className="grid gap-4 md:grid-cols-2">
          <Field label="Naam">
            <input className="input" name="name" required />
          </Field>
          <Field label="E-mailadres">
            <input className="input" name="email" type="email" required />
          </Field>
          <Field label="Rol">
            <RoleSelect />
          </Field>
          <Field label="Tijdelijk wachtwoord (minstens 10 tekens)">
            <input className="input" name="password" type="password" autoComplete="new-password" minLength={10} required />
          </Field>
          <Field label="Kleur in de agenda">
            <input className="h-10 w-16 rounded border border-slate-300" name="color" type="color" defaultValue="#0ea5e9" />
          </Field>
        </ActionForm>
      </section>
    </div>
  );
}
