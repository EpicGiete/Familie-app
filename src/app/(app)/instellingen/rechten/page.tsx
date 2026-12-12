import { requireAccess } from "@/lib/auth";
import { getAllPermissions } from "@/lib/permissions";
import { ActionForm } from "@/components/action-form";
import { updatePermissions } from "@/app/actions/settings";
import { LEVELS, LOCKED_ROLE, MODULES, ROLES } from "@/lib/modules";

export const metadata = { title: "Toegangsrechten" };

export default async function PermissionsPage() {
  await requireAccess("settings", "write");
  const perms = await getAllPermissions();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Toegangsrechten</h1>
        <p className="text-slate-500">
          Kies per rol wat iemand mag. Ouders hebben altijd volledige rechten, zodat niemand zichzelf kan buitensluiten.
        </p>
      </div>
      <ActionForm action={updatePermissions} submitLabel="Rechten opslaan" className="card space-y-4 overflow-x-auto">
        <table className="w-full min-w-[540px] text-left">
          <thead>
            <tr className="text-sm text-slate-500">
              <th className="py-2 pr-4 font-medium">Onderdeel</th>
              {ROLES.map((r) => (
                <th key={r.id} className="py-2 pr-4 font-medium">
                  {r.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {MODULES.map((m) => (
              <tr key={m.id} className="border-t border-slate-100">
                <td className="py-3 pr-4">
                  {m.icon} {m.label}
                </td>
                {ROLES.map((r) => (
                  <td key={r.id} className="py-3 pr-4">
                    {r.id === LOCKED_ROLE ? (
                      <span className="text-sm text-slate-500">Lezen en wijzigen</span>
                    ) : (
                      <select className="input" name={`${r.id}:${m.id}`} defaultValue={perms[r.id][m.id]}>
                        {LEVELS.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.label}
                          </option>
                        ))}
                      </select>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </ActionForm>
    </div>
  );
}
