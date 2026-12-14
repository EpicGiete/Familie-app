// Thema's en weergavevoorkeuren. Gedeeld door server- en clientcode.
// De kleuren zelf staan als design tokens in globals.css, per [data-theme="..."].

export const THEMES = [
  {
    id: "landelijk-noord",
    name: "Landelijk Noord",
    kind: "light",
    description: "Linnen, Turner Oak en recupsteen. Het standaard lichte thema.",
    swatches: ["#F3EFE8", "#24272A", "#8A5A34", "#A65D45"],
    themeColor: "#F3EFE8",
  },
  {
    id: "brugse-avond",
    name: "Brugse Avond",
    kind: "dark",
    description: "Donker zoals de Brugse pannen, met warm eikenhout. Het standaard donkere thema.",
    swatches: ["#1E2124", "#EEE8DE", "#C89B6D", "#C9785C"],
    themeColor: "#1E2124",
  },
  {
    id: "fjord",
    name: "Fjord",
    kind: "light",
    description: "Koel Scandinavisch: kalkwit, blauwgrijs en berk.",
    swatches: ["#EEF1F0", "#1F2A30", "#3E6474", "#C08A5B"],
    themeColor: "#EEF1F0",
  },
  {
    id: "boomgaard",
    name: "Boomgaard",
    kind: "light",
    description: "Speels voor de kinderen: rondere vormen, appelgroen en oker.",
    swatches: ["#FFF8EC", "#2B2620", "#3F7D4E", "#E0A21B"],
    themeColor: "#FFF8EC",
  },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];
export const THEME_IDS = THEMES.map((t) => t.id) as [ThemeId, ...ThemeId[]];

export const THEME_MODES = [
  { id: "sun", label: "Met de zon mee", description: "Licht thema overdag, donker thema na zonsondergang." },
  { id: "system", label: "Zoals mijn gsm of pc", description: "Volgt de lichte of donkere modus van het toestel waarop je kijkt." },
  { id: "fixed", label: "Altijd hetzelfde thema", description: "Eén thema dat nooit wisselt." },
] as const;

export type ThemeMode = (typeof THEME_MODES)[number]["id"];
export const THEME_MODE_IDS = THEME_MODES.map((m) => m.id) as [ThemeMode, ...ThemeMode[]];

export type ThemePrefs = { mode: ThemeMode; light: ThemeId; dark: ThemeId; fixed: ThemeId };

export const DEFAULT_THEME_PREFS: ThemePrefs = {
  mode: "sun",
  light: "landelijk-noord",
  dark: "brugse-avond",
  fixed: "landelijk-noord",
};

// Voor wie (nog) niet is aangemeld, zoals op het aanmeldscherm.
export const LOGGED_OUT_PREFS: ThemePrefs = { ...DEFAULT_THEME_PREFS, mode: "system" };

export type Location = { lat: number; lon: number };
// Standaard: Brussel, tot de coördinaten van het huis ingevuld zijn (Instellingen › Huis en muurscherm).
export const DEFAULT_LOCATION: Location = { lat: 50.85, lon: 4.35 };

// Alles wat de browser nodig heeft om zelf het juiste thema te kiezen.
export type ThemeConfig = ThemePrefs & Location & { colors: Record<string, string> };

export const themeById = (id: string) => THEMES.find((t) => t.id === id) ?? THEMES[0];

export function makeThemeConfig(prefs: ThemePrefs, location: Location): ThemeConfig {
  return { ...prefs, ...location, colors: Object.fromEntries(THEMES.map((t) => [t.id, t.themeColor])) };
}

// Zonsopgang en -ondergang rond het tijdstip `now` (ms), voor een plaats in graden (oost positief).
// Bewust zonder verwijzingen naar iets buiten de functie: ze wordt ook als tekst in een inline script gezet.
export function sunTimes(now: number, lat: number, lon: number): { rise: number | null; set: number | null; day: boolean } {
  const rad = Math.PI / 180;
  const dayMs = 86400000;
  const j2000 = 946728000000; // 1 januari 2000, 12:00 UTC
  const d = (now - j2000) / dayMs;
  const jStar = Math.round(d + lon / 360) - lon / 360;
  const m = (((357.5291 + 0.98560028 * jStar) % 360) + 360) % 360;
  const c = 1.9148 * Math.sin(m * rad) + 0.02 * Math.sin(2 * m * rad) + 0.0003 * Math.sin(3 * m * rad);
  const l = (m + c + 180 + 102.9372) % 360;
  const transit = jStar + 0.0053 * Math.sin(m * rad) - 0.0069 * Math.sin(2 * l * rad);
  const decl = Math.asin(Math.sin(l * rad) * Math.sin(23.4397 * rad));
  const cosH = (Math.sin(-0.833 * rad) - Math.sin(lat * rad) * Math.sin(decl)) / (Math.cos(lat * rad) * Math.cos(decl));
  if (cosH <= -1) return { rise: null, set: null, day: true };
  if (cosH >= 1) return { rise: null, set: null, day: false };
  const h = Math.acos(cosH) / rad / 360;
  const rise = j2000 + (transit - h) * dayMs;
  const set = j2000 + (transit + h) * dayMs;
  return { rise, set, day: now >= rise && now < set };
}

// Welk thema nu getoond wordt. `prefersDark` is null op de server (toestelmodus onbekend).
export function resolveTheme(c: ThemeConfig, now: number, prefersDark: boolean | null): ThemeId {
  if (c.mode === "fixed") return c.fixed;
  const dark = c.mode === "system" ? prefersDark === true : !sunTimes(now, c.lat, c.lon).day;
  return dark ? c.dark : c.light;
}

// Thema op dit moment, zoals de server het kan bepalen (zonder de modus van het toestel).
export const currentServerTheme = (c: ThemeConfig) => resolveTheme(c, Date.now(), null);

// Zonsopgang en -ondergang van vandaag.
export const sunToday = (l: Location) => sunTimes(Date.now(), l.lat, l.lon);

// Script dat in <head> draait vóór de pagina getekend wordt, zodat er nooit een verkeerd thema flitst.
export function themeBootScript(c: ThemeConfig) {
  const cfg = JSON.stringify(c).replace(/</g, "\\u003c");
  return `(function(c){try{var dark=false;if(c.mode==="system")dark=window.matchMedia("(prefers-color-scheme: dark)").matches;else if(c.mode==="sun")dark=!(${sunTimes.toString()})(Date.now(),c.lat,c.lon).day;var id=c.mode==="fixed"?c.fixed:dark?c.dark:c.light;document.documentElement.setAttribute("data-theme",id);var m=document.querySelector('meta[name="theme-color"]');if(m&&c.colors[id])m.setAttribute("content",c.colors[id]);}catch(e){}})(${cfg})`;
}
