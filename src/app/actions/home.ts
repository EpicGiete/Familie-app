"use server";

import { revalidatePath } from "next/cache";
import * as z from "zod";
import { db } from "@/db";
import { homeDevices } from "@/db/schema";
import { requireAccess } from "@/lib/auth";
import { deleteSetting, getConnection, getProvider, getSetting, sendCommand, setSetting, type HaConnection } from "@/lib/home";
import { testHomeAssistant } from "@/lib/home/home-assistant";
import { notifyChange } from "@/lib/live";
import type { FormState } from "@/lib/validation";

const DeviceId = z.string().regex(/^(light|switch|cover|climate|media_player|scene)\.[a-z0-9_]+$/);
const CommandSchema = z.discriminatedUnion("action", [
  z.object({ action: z.enum(["toggle", "turn_on", "turn_off", "open", "close", "stop", "play_pause", "next", "previous", "activate"]) }),
  z.object({ action: z.literal("level"), value: z.number().min(0).max(100) }),
  z.object({ action: z.literal("target_temp"), value: z.number().min(5).max(30) }),
]);

/** Een toestel bedienen (licht, rolluik, thermostaat, Sonos, scène). */
export async function homeCommand(id: string, command: unknown): Promise<{ error?: string }> {
  await requireAccess("home", "write");
  const parsedId = DeviceId.safeParse(id);
  const parsed = CommandSchema.safeParse(command);
  if (!parsedId.success || !parsed.success) return { error: "Ongeldige opdracht" };
  try {
    await sendCommand(parsedId.data, parsed.data);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Bedienen mislukt" };
  }
  await notifyChange("home");
  return {};
}

const DeviceSchema = z.object({
  id: z.string().min(3).max(200),
  name: z.string().trim().max(60),
  room: z.string().trim().max(60),
  hidden: z.boolean(),
  favorite: z.boolean(),
  sort: z.coerce.number().int().min(0).max(9999),
});

function changed() {
  revalidatePath("/huis", "layout");
  revalidatePath("/instellingen/huis");
  revalidatePath("/muur");
}

export async function updateDevice(_: FormState, formData: FormData): Promise<FormState> {
  await requireAccess("settings", "write");
  const parsed = DeviceSchema.safeParse({
    id: formData.get("id"),
    name: formData.get("name") ?? "",
    room: formData.get("room") ?? "",
    hidden: formData.get("hidden") === "on",
    favorite: formData.get("favorite") === "on",
    sort: formData.get("sort") || 100,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { id, ...rest } = parsed.data;
  const values = { ...rest, name: rest.name || null, room: rest.room || null };
  await db.insert(homeDevices).values({ id, ...values }).onConflictDoUpdate({ target: homeDevices.id, set: values });
  changed();
  await notifyChange("home");
  return { ok: "Opgeslagen." };
}

const EnergySchema = z.object({
  solar: z.string().max(200),
  home: z.string().max(200),
  grid: z.string().max(200),
  battery: z.string().max(200),
  batteryPct: z.string().max(200),
});

export async function updateEnergyMapping(_: FormState, formData: FormData): Promise<FormState> {
  await requireAccess("settings", "write");
  const parsed = EnergySchema.safeParse(Object.fromEntries(["solar", "home", "grid", "battery", "batteryPct"].map((k) => [k, formData.get(k) ?? ""])));
  if (!parsed.success) return { error: "Ongeldige keuze" };
  const clean = Object.fromEntries(Object.entries(parsed.data).filter(([, v]) => v));
  await setSetting("energy", clean);
  changed();
  return { ok: "Energiemeters opgeslagen." };
}

export async function resetEnergyMapping(): Promise<void> {
  await requireAccess("settings", "write");
  await setSetting("energy", (await getProvider()).defaultEnergyMapping?.() ?? {});
  changed();
}

const WeatherSchema = z.object({
  place: z.string().trim().max(60),
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
});

export async function updateWeather(_: FormState, formData: FormData): Promise<FormState> {
  await requireAccess("settings", "write");
  if (!formData.get("lat") && !formData.get("lon")) {
    await setSetting("weather", null);
    changed();
    return { ok: "Weerbericht uitgeschakeld." };
  }
  const parsed = WeatherSchema.safeParse({ place: formData.get("place") ?? "", lat: formData.get("lat"), lon: formData.get("lon") });
  if (!parsed.success) return { error: "Vul een geldige breedte- en lengtegraad in (bv. 51.05 en 3.72)." };
  await setSetting("weather", parsed.data);
  changed();
  return { ok: "Locatie voor het weerbericht opgeslagen." };
}

// ---------- Koppeling met Home Assistant ----------

const ConnectionSchema = z.object({
  url: z
    .string()
    .trim()
    .min(1, { error: "Vul het adres van Home Assistant in, bv. http://192.168.1.20:8123." })
    .max(300)
    .refine((v) => /^https?:\/\/[^\s/]+/i.test(v) && URL.canParse(v), { error: "Het adres moet beginnen met http:// of https://, bv. http://192.168.1.20:8123." })
    .transform((v) => v.replace(/\/+$/, "")),
  token: z.string().trim().max(1000),
});

/** Leest het formulier. Een leeg tokenveld betekent: de token die al opgeslagen is behouden. */
async function readConnection(formData: FormData): Promise<{ data: HaConnection } | { error: string }> {
  const parsed = ConnectionSchema.safeParse({ url: formData.get("url") ?? "", token: formData.get("token") ?? "" });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const token = parsed.data.token || (await getConnection())?.token || "";
  if (!token) return { error: "Plak de long-lived access token uit Home Assistant (Profiel → Beveiliging)." };
  return { data: { url: parsed.data.url, token } };
}

/** Het formulier heeft twee knoppen: "test" (niets opslaan) en "save" (testen en opslaan). */
export async function connectionAction(state: FormState, formData: FormData): Promise<FormState> {
  return formData.get("intent") === "test" ? testConnection(state, formData) : saveConnection(state, formData);
}

/** Test de ingevulde gegevens zonder iets op te slaan. */
async function testConnection(_: FormState, formData: FormData): Promise<FormState> {
  await requireAccess("settings", "write");
  const conn = await readConnection(formData);
  if ("error" in conn) return { error: conn.error };
  const result = await testHomeAssistant(conn.data.url, conn.data.token);
  if (!result.ok) return { error: result.error };
  return { ok: `Verbinding gelukt${result.version ? ` met Home Assistant ${result.version}` : ""}: ${result.devices} toestellen gevonden.` };
}

/** Test en bewaar. Lukt de test niet, dan wordt er niets opgeslagen. */
async function saveConnection(_: FormState, formData: FormData): Promise<FormState> {
  await requireAccess("settings", "write");
  const conn = await readConnection(formData);
  if ("error" in conn) return { error: conn.error };
  const result = await testHomeAssistant(conn.data.url, conn.data.token);
  if (!result.ok) return { error: `Niet opgeslagen. ${result.error}` };
  const previous = await getSetting<HaConnection | null>("connection", null);
  await setSetting("connection", conn.data);
  // Andere bron: de energiemeters van de simulator kloppen niet meer, dus opnieuw de standaard nemen.
  if (previous?.url !== conn.data.url) await setSetting("energy", (await getProvider()).defaultEnergyMapping?.() ?? {});
  changed();
  await notifyChange("home");
  return { ok: `Opgeslagen. Home Assistant is gekoppeld: ${result.devices} toestellen gevonden.` };
}

/** De koppeling uit de app wissen: dan gelden HA_URL en HA_TOKEN uit .env, of anders de simulator. */
export async function removeConnection(): Promise<void> {
  await requireAccess("settings", "write");
  await deleteSetting("connection");
  await setSetting("energy", (await getProvider()).defaultEnergyMapping?.() ?? {});
  changed();
  await notifyChange("home");
}
