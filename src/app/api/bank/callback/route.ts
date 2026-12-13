import { cookies, headers } from "next/headers";
import { getCurrentUser } from "@/lib/auth";
import { hasAccess } from "@/lib/permissions";
import { completeAuthorization } from "@/lib/enable-banking";

export const dynamic = "force-dynamic";

// De bank stuurt de gebruiker hierheen terug na aanmelden met itsme of kaartlezer.
export async function GET(request: Request) {
  const url = new URL(request.url);
  // Achter Docker of een reverse proxy is request.url niet altijd het adres dat de browser ziet.
  const h = await headers();
  const base = `${h.get("x-forwarded-proto") ?? url.protocol.replace(":", "")}://${h.get("x-forwarded-host") ?? h.get("host") ?? url.host}`;
  const back = (q: string) => Response.redirect(`${base}/financien/bank?${q}`, 303);
  const user = await getCurrentUser();
  if (!user || !hasAccess(user.permissions, "settings", "write")) return back("fout=geen-toegang");
  const store = await cookies();
  const state = store.get("bank_state")?.value;
  store.delete("bank_state");
  if (!state || state !== url.searchParams.get("state")) return back("fout=ongeldige-terugkeer");
  const code = url.searchParams.get("code");
  if (!code) return back(`fout=${encodeURIComponent(url.searchParams.get("error_description") ?? url.searchParams.get("error") ?? "geannuleerd")}`);
  try {
    await completeAuthorization(code);
  } catch (err) {
    return back(`fout=${encodeURIComponent(err instanceof Error ? err.message : "onbekend")}`);
  }
  return back("ok=1");
}
