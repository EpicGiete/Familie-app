import "server-only";
import { db } from "@/db";
import { homeDevices, homeSettings } from "@/db/schema";
import { eq } from "drizzle-orm";
import { homeAssistant } from "./home-assistant";
import { simulator } from "./simulator";
import type { Command, Device, EnergyMapping, EnergySnapshot, HomeProvider } from "./types";

export type { Command, Device, EnergyMapping, EnergySnapshot } from "./types";

/** Welke bron gebruiken we? Home Assistant zodra HA_URL en HA_TOKEN ingevuld zijn, anders de simulator. */
export function getProvider(): HomeProvider {
  const choice = (process.env.HOME_PROVIDER ?? "").toLowerCase();
  const url = process.env.HA_URL;
  const token = process.env.HA_TOKEN;
  if (choice === "simulator") return simulator;
  if (url && token) return homeAssistant(url, token);
  return simulator;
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

export async function getEnergyMapping(provider = getProvider()): Promise<EnergyMapping> {
  return getSetting<EnergyMapping>("energy", provider.defaultEnergyMapping?.() ?? {});
}

/** Alle toestellen, aangevuld met de eigen namen, ruimtes en keuzes uit de instellingen. */
export async function getHomeState(): Promise<HomeState> {
  const provider = getProvider();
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
  await getProvider().command(id, cmd);
}
