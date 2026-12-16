import "server-only";
import { db } from "@/db";
import { homeDevices, homeSettings } from "@/db/schema";
import { eq } from "drizzle-orm";
import { homeAssistant } from "./home-assistant";
import { simulator } from "./simulator";
import type { Command, Device, EnergyMapping, EnergySnapshot, HomeProvider } from "./types";

export type { Command, Device, EnergyMapping, EnergySnapshot } from "./types";

/** Adres en token van Home Assistant, zoals een ouder ze instelt bij Instellingen → Huis. */
export type HaConnection = { url: string; token: string };

/** Waar komen adres en token vandaan? De instellingen in de app gaan voor op HA_URL en HA_TOKEN uit .env. */
export async function getConnection(): Promise<(HaConnection & { source: "app" | "env" }) | null> {
  const saved = await getSetting<HaConnection | null>("connection", null);
  if (saved?.url && saved.token) return { ...saved, source: "app" };
  const url = process.env.HA_URL;
  const token = process.env.HA_TOKEN;
  if (url && token) return { url, token, source: "env" };
  return null;
}

/** Welke bron gebruiken we? Home Assistant zodra er een adres en token zijn, anders de simulator. */
export async function getProvider(): Promise<HomeProvider> {
  if ((process.env.HOME_PROVIDER ?? "").toLowerCase() === "simulator") return simulator;
  const conn = await getConnection();
  return conn ? homeAssistant(conn.url, conn.token) : simulator;
}

import type { HomeDevice, HomeState } from "./client-types";
export type { HomeDevice, HomeState } from "./client-types";

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const [row] = await db.select().from(homeSettings).where(eq(homeSettings.key, key)).limit(1);
  return (row?.value as T) ?? fallback;
}

export async function setSetting(key: string, value: unknown) {
  await db.insert(homeSettings).values({ key, value }).onConflictDoUpdate({ target: homeSettings.key, set: { value } });
}

export async function deleteSetting(key: string) {
  await db.delete(homeSettings).where(eq(homeSettings.key, key));
}

export async function getEnergyMapping(provider?: HomeProvider): Promise<EnergyMapping> {
  const p = provider ?? (await getProvider());
  return getSetting<EnergyMapping>("energy", p.defaultEnergyMapping?.() ?? {});
}

/** Alle toestellen, aangevuld met de eigen namen, ruimtes en keuzes uit de instellingen. */
export async function getHomeState(): Promise<HomeState> {
  const provider = await getProvider();
  let raw: Device[] = [];
  let error: string | null = null;
  try {
    raw = await provider.list();
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }
  const overrides = new Map((await db.select().from(homeDevices)).map((r) => [r.id, r]));
  const devices: HomeDevice[] = raw.map((d) => {
    const o = overrides.get(d.id);
    return {
      ...d,
      originalName: d.name,
      originalRoom: d.room,
      name: o?.name || d.name,
      room: o?.room || d.room,
      hidden: o?.hidden ?? false,
      favorite: o?.favorite ?? false,
      sort: o?.sort ?? 100,
    };
  });
  devices.sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name, "nl"));

  const mapping = await getEnergyMapping(provider);
  const val = (id?: string) => (id ? (raw.find((d) => d.id === id)?.value ?? null) : null);
  const energy: EnergySnapshot | null = Object.values(mapping).some(Boolean)
    ? {
        solarW: val(mapping.solar),
        homeW: val(mapping.home),
        gridW: val(mapping.grid),
        batteryW: val(mapping.battery),
        batteryPct: val(mapping.batteryPct),
      }
    : null;
  return { provider: provider.name, error, devices, energy };
}

export async function sendCommand(id: string, cmd: Command) {
  await (await getProvider()).command(id, cmd);
}
