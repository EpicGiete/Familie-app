import "server-only";
import { getSetting } from "./home";

export type WeatherLocation = { place: string; lat: number; lon: number };
export type Weather = {
  place: string;
  now: { temp: number; code: number };
  days: { date: string; code: number; min: number; max: number; rain: number }[];
};

const g = globalThis as unknown as { weatherCache?: { key: string; at: number; data: Weather } };

/** Weerbericht van Open-Meteo (gratis, geen sleutel nodig), 15 minuten in het geheugen. */
export async function getWeather(): Promise<Weather | null> {
  const loc = await getSetting<WeatherLocation | null>("weather", null);
  if (!loc) return null;
  const key = `${loc.lat},${loc.lon}`;
  if (g.weatherCache?.key === key && Date.now() - g.weatherCache.at < 15 * 60_000) return g.weatherCache.data;
  const url = new URL(process.env.WEATHER_API_URL ?? "https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(loc.lat));
  url.searchParams.set("longitude", String(loc.lon));
  url.searchParams.set("current", "temperature_2m,weather_code");
  url.searchParams.set("daily", "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max");
  url.searchParams.set("timezone", "Europe/Brussels");
  url.searchParams.set("forecast_days", "3");
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000), cache: "no-store" });
    if (!res.ok) throw new Error(String(res.status));
    const j = await res.json();
    const data: Weather = {
      place: loc.place,
      now: { temp: Math.round(j.current.temperature_2m), code: j.current.weather_code },
      days: (j.daily.time as string[]).map((date, i) => ({
        date,
        code: j.daily.weather_code[i],
        min: Math.round(j.daily.temperature_2m_min[i]),
        max: Math.round(j.daily.temperature_2m_max[i]),
        rain: j.daily.precipitation_probability_max?.[i] ?? 0,
      })),
    };
    g.weatherCache = { key, at: Date.now(), data };
    return data;
  } catch (err) {
    console.error("[weer] ophalen mislukt", err);
    return g.weatherCache?.key === key ? g.weatherCache.data : null;
  }
}

/** WMO-weercodes naar een icoon en een korte omschrijving. */
export function weatherInfo(code: number): { icon: string; label: string } {
  if (code === 0) return { icon: "☀️", label: "Zonnig" };
  if (code <= 2) return { icon: "🌤️", label: "Licht bewolkt" };
  if (code === 3) return { icon: "☁️", label: "Bewolkt" };
  if (code <= 48) return { icon: "🌫️", label: "Mist" };
  if (code <= 57) return { icon: "🌦️", label: "Motregen" };
  if (code <= 67) return { icon: "🌧️", label: "Regen" };
  if (code <= 77) return { icon: "❄️", label: "Sneeuw" };
  if (code <= 82) return { icon: "🌧️", label: "Buien" };
  if (code <= 86) return { icon: "🌨️", label: "Sneeuwbuien" };
  return { icon: "⛈️", label: "Onweer" };
}
