import { getCurrentUser } from "@/lib/auth";
import { hasAccess } from "@/lib/permissions";
import { getHomeState } from "@/lib/home";

export const dynamic = "force-dynamic";

// Actuele toestand van alle toestellen; de huispagina en het muurscherm vragen dit elke paar seconden op.
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new Response("Niet aangemeld", { status: 401 });
  if (!hasAccess(user.permissions, "home", "read")) return new Response("Geen toegang", { status: 403 });
  return Response.json(await getHomeState(), { headers: { "Cache-Control": "no-store" } });
}
