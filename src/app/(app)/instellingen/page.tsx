import Link from "next/link";
import { ActionForm, Field } from "@/components/action-form";
import { logout } from "@/app/actions/auth";
import { changeOwnPassword } from "@/app/actions/settings";
import { requireUser } from "@/lib/auth";
import { hasAccess } from "@/lib/permissions";
import { roleLabel } from "@/lib/modules";

export const metadata = { title: "Instellingen" };

export default async function SettingsPage() {
  const user = await requireUser();
  const canManage = hasAccess(user.permissions, "settings", "write");
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Instellingen</h1>
      {canManage && (
        <div className="grid gap-4 sm:grid-cols-3">
          <Link href="/instellingen/gebruikers" className="card hover:border-indigo-300">
            <div className="text-2xl">👨‍👩‍👧‍👧</div>
            <div className="mt-2 font-medium">Gebruikers</div>
            <p className="text-sm text-slate-500">Accounts toevoegen, rol wijzigen of toegang intrekken</p>
          </Link>
          <Link href="/instellingen/rechten" className="card hover:border-indigo-300">
            <div className="text-2xl">🔐</div>
            <div className="mt-2 font-medium">Toegangsrechten</div>
            <p className="text-sm text-slate-500">Bepaal per rol wat kinderen en externen mogen</p>
          </Link>
          <Link href="/instellingen/winkels" className="card hover:border-indigo-300">
            <div className="text-2xl">🏪</div>
            <div className="mt-2 font-medium">Winkels</div>
            <p className="text-sm text-slate-500">Winkels voor de boodschappenlijst en de financiën</p>
          </Link>
          <Link href="/instellingen/huis" className="card hover:border-indigo-300">
            <div className="text-2xl">🏠</div>
            <div className="mt-2 font-medium">Huis en muurscherm</div>
            <p className="text-sm text-slate-500">Domotica-koppeling, toestellen, energie en weerbericht</p>
          </Link>
        </div>
      )}
      <Link href="/instellingen/weergave" className="card flex items-center justify-between gap-4 hover:border-indigo-300">
        <div>
          <div className="text-2xl">🎨</div>
          <div className="mt-2 font-medium">Weergave</div>
          <p className="text-sm text-slate-500">
            {canManage ? "Thema per account: licht, donker, met de zon mee of zoals je toestel" : "Kies je thema: licht, donker, met de zon mee of zoals je toestel"}
          </p>
        </div>
        <span className="text-slate-400" aria-hidden="true">›</span>
      </Link>
      <section className="card space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Mijn account</h2>
          <p className="text-sm text-slate-500">
            {user.name} · {user.email} · {roleLabel(user.role)}
          </p>
        </div>
        <ActionForm action={changeOwnPassword} submitLabel="Wachtwoord wijzigen">
          <Field label="Huidig wachtwoord">
            <input className="input" name="current" type="password" autoComplete="current-password" required />
          </Field>
          <Field label="Nieuw wachtwoord (minstens 10 tekens)">
            <input className="input" name="password" type="password" autoComplete="new-password" minLength={10} required />
          </Field>
        </ActionForm>
      </section>
      <form action={logout}>
        <button className="btn-secondary">Afmelden</button>
      </form>
    </div>
  );
}
