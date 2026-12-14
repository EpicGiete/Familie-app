import "server-only";
import { cache } from "react";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { userPreferences } from "@/db/schema";
import { getSetting } from "./home";
import {
  DEFAULT_LOCATION,
  DEFAULT_THEME_PREFS,
  LOGGED_OUT_PREFS,
  THEME_IDS,
  THEME_MODE_IDS,
  makeThemeConfig,
  type Location,
  type ThemeId,
  type ThemeMode,
  type ThemePrefs,
} from "./themes";

const asTheme = (v: string, fallback: ThemeId) => ((THEME_IDS as string[]).includes(v) ? (v as ThemeId) : fallback);
const asMode = (v: string) => ((THEME_MODE_IDS as string[]).includes(v) ? (v as ThemeMode) : DEFAULT_THEME_PREFS.mode);

export const getThemePrefs = cache(async (userId: string): Promise<ThemePrefs> => {
  const [row] = await db.select().from(userPreferences).where(eq(userPreferences.userId, userId));
  if (!row) return DEFAULT_THEME_PREFS;
  return {
    mode: asMode(row.themeMode),
    light: asTheme(row.themeLight, DEFAULT_THEME_PREFS.light),
    dark: asTheme(row.themeDark, DEFAULT_THEME_PREFS.dark),
    fixed: asTheme(row.themeFixed, DEFAULT_THEME_PREFS.fixed),
  };
});

// Ligging van het huis: dezelfde coördinaten als voor het weerbericht (Instellingen › Huis en muurscherm).
export const getLocation = cache(async (): Promise<Location> => {
  const v = await getSetting<Partial<Location> | null>("weather", null);
  if (typeof v?.lat === "number" && typeof v?.lon === "number") return { lat: v.lat, lon: v.lon };
  return DEFAULT_LOCATION;
});

export async function saveThemePrefs(userId: string, prefs: ThemePrefs) {
  const values = { themeMode: prefs.mode, themeLight: prefs.light, themeDark: prefs.dark, themeFixed: prefs.fixed };
  await db
    .insert(userPreferences)
    .values({ userId, ...values })
    .onConflictDoUpdate({ target: userPreferences.userId, set: { ...values, updatedAt: new Date() } });
}

// Themaconfiguratie voor de aangemelde gebruiker, of de standaard op het aanmeldscherm.
// Lukt de database niet (bv. tijdens 'next build'), dan gewoon de standaard.
export async function getThemeConfig(userId: string | null) {
  try {
    const prefs = userId ? await getThemePrefs(userId) : LOGGED_OUT_PREFS;
    return makeThemeConfig(prefs, await getLocation());
  } catch {
    return makeThemeConfig(userId ? DEFAULT_THEME_PREFS : LOGGED_OUT_PREFS, DEFAULT_LOCATION);
  }
}
