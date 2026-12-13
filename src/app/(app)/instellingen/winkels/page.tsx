import Link from "next/link";
import { asc, desc } from "drizzle-orm";
import { db } from "@/db";
import { stores } from "@/db/schema";
import { requireAccess } from "@/lib/auth";
import { getCategoryOptions } from "@/lib/finance-queries";
import { ActionForm, Field } from "@/components/action-form";
import { createStore, deleteStore, updateStore } from "@/app/actions/stores";

export const metadata = { title: "Winkels" };

type Option = { id: string; name: string; icon: string };

function CategorySelect({ options, value }: { options: Option[]; value?: string | null }) {
  return (
    <select className="input py-1 text-sm" name="categoryId" defaultValue={value ?? "boodschappen"}>
      {options.map((c) => (
        <option key={c.id} value={c.id}>
          {c.icon} {c.name}
        </option>
      ))}
    </select>
  );
}

export default async function StoresPage() {
  await requireAccess("settings", "write");
  const list = await db.select().from(stores).orderBy(desc(stores.forShopping), asc(stores.name));
  const categories = await getCategoryOptions();
  const expense = categories.filter((c) => !["inkomen", "terugbetaling", "sparen", "intern"].includes(c.id));
  return (
    <div className="space-y-6">
      <Link href="/instellingen" className="text-sm text-indigo-600">
        ‹ Instellingen
      </Link>
      <div>
        <h1 className="text-2xl font-semibold">Winkels</h1>
        <p className="text-slate-500">
          Winkels met een vinkje bij &quot;Boodschappen&quot; kun je kiezen bij de boodschappenlijst. De categorie bepaalt waar uitgaven
          bij die winkel terechtkomen in de financiën.
        </p>
      </div>

      <section className="card">
        <h2 className="mb-4 font-semibold">Nieuwe winkel</h2>
        <ActionForm action={createStore} submitLabel="Toevoegen" className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field label="Naam">
            <input className="input" name="name" placeholder="Bv. Bakkerij Janssens" required />
          </Field>
          <Field label="Categorie">
            <CategorySelect options={expense} />
          </Field>
          <label className="flex items-center gap-2 pb-2 text-sm">
            <input type="checkbox" name="forShopping" defaultChecked /> Boodschappen
          </label>
        </ActionForm>
      </section>

      <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
        {list.map((s) => (
          <li key={s.id} className="px-4 py-3">
            <form action={updateStore} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="id" value={s.id} />
              <input className="input min-w-40 flex-1 py-1" name="name" defaultValue={s.name} required />
              <div className="w-56">
                <CategorySelect options={expense} value={s.categoryId} />
              </div>
              <label className="flex items-center gap-1 text-sm">
                <input type="checkbox" name="forShopping" defaultChecked={s.forShopping} /> Boodschappen
              </label>
              <button className="btn-secondary px-3 py-1 text-sm">Opslaan</button>
              <button formAction={deleteStore} className="px-2 text-sm text-red-600 hover:underline">
                Verwijderen
              </button>
            </form>
          </li>
        ))}
      </ul>
    </div>
  );
}
