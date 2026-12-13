"use server";

import { revalidatePath } from "next/cache";
import * as z from "zod";
import { db } from "@/db";
import { homeDevices } from "@/db/schema";
import { requireAccess } from "@/lib/auth";
import { getProvider, sendCommand, setSetting } from "@/lib/home";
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
  await setSetting("energy", getProvider().defaultEnergyMapping?.() ?? {});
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
