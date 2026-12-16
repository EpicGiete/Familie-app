import type { Device, DeviceKind, HomeProvider } from "./types";

// Koppeling met Home Assistant via de REST-API en een "long-lived access token".
// Home Assistant is de centrale hub: Qbus (via de Qbus MQTT-gateway), Sonos, de
// omvormer/thuisbatterij (EMS) en de digitale meter komen daar allemaal samen.

type HaState = {
  entity_id: string;
  state: string;
  attributes: Record<string, unknown> & {
    friendly_name?: string;
    brightness?: number;
    current_position?: number;
    current_temperature?: number;
    temperature?: number;
    supported_color_modes?: string[];
    volume_level?: number;
    media_title?: string;
    media_artist?: string;
    unit_of_measurement?: string;
    device_class?: string;
  };
};

const DOMAINS: Record<string, DeviceKind> = {
  light: "light",
  switch: "switch",
  cover: "cover",
  climate: "climate",
  media_player: "media",
  scene: "scene",
  sensor: "sensor",
};
const SENSOR_CLASSES = new Set(["power", "energy", "battery", "temperature"]);

const g = globalThis as unknown as { haAreas?: { base: string; at: number; map: Record<string, string | null> } };

export function homeAssistant(baseUrl: string, token: string): HomeProvider {
  const base = baseUrl.replace(/\/+$/, "");
  async function api<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${base}/api${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (res.status === 401) throw new Error("Home Assistant weigert de toegangssleutel (token).");
    if (!res.ok) throw new Error(`Home Assistant antwoordde met ${res.status}`);
    const type = res.headers.get("content-type") ?? "";
    return (type.includes("json") ? res.json() : res.text()) as Promise<T>;
  }

  /** Ruimtes (areas) zitten niet in /api/states: één keer per 5 minuten opvragen via een template. */
  async function areas() {
    if (g.haAreas?.base === base && Date.now() - g.haAreas.at < 5 * 60_000) return g.haAreas.map;
    try {
      const template =
        '{ {%- for s in states -%}"{{ s.entity_id }}":{{ area_name(s.entity_id) | tojson }}{{ "," if not loop.last }}{%- endfor -%} }';
      const raw = await api<string>("/template", { method: "POST", body: JSON.stringify({ template }) });
      const map = JSON.parse(typeof raw === "string" ? raw : JSON.stringify(raw)) as Record<string, string | null>;
      g.haAreas = { base, at: Date.now(), map };
      return map;
    } catch {
      return g.haAreas?.base === base ? g.haAreas.map : {};
    }
  }

  return {
    name: "Home Assistant",
    async list() {
      const [states, areaMap] = await Promise.all([api<HaState[]>("/states"), areas()]);
      const out: Device[] = [];
      for (const s of states) {
        const domain = s.entity_id.split(".")[0];
        const kind = DOMAINS[domain];
        if (!kind) continue;
        const a = s.attributes;
        if (kind === "sensor" && !SENSOR_CLASSES.has(String(a.device_class ?? ""))) continue;
        const d: Device = {
          id: s.entity_id,
          kind,
          name: a.friendly_name ?? s.entity_id,
          room: areaMap[s.entity_id] ?? null,
          available: s.state !== "unavailable" && s.state !== "unknown",
        };
        switch (kind) {
          case "light":
            d.on = s.state === "on";
            d.dimmable = (a.supported_color_modes ?? []).some((m) => m !== "onoff");
            if (d.dimmable) d.level = typeof a.brightness === "number" ? Math.round((a.brightness / 255) * 100) : 0;
            break;
          case "switch":
            d.on = s.state === "on";
            break;
          case "cover":
            d.on = s.state === "open" || s.state === "opening";
            d.level = typeof a.current_position === "number" ? a.current_position : d.on ? 100 : 0;
            break;
          case "climate":
            d.on = s.state !== "off";
            d.currentTemp = a.current_temperature ?? null;
            d.targetTemp = a.temperature ?? null;
            break;
          case "media":
            d.on = s.state === "playing";
            d.level = typeof a.volume_level === "number" ? Math.round(a.volume_level * 100) : undefined;
            d.title = a.media_title ?? null;
            d.artist = a.media_artist ?? null;
            break;
          case "sensor": {
            const n = Number(s.state);
            d.value = Number.isFinite(n) ? n : null;
            d.unit = a.unit_of_measurement ?? null;
            d.deviceClass = a.device_class ?? null;
            // kW altijd omzetten naar W, zodat de energiekaart met één eenheid werkt.
            if (d.unit === "kW" && d.value != null) {
              d.value = d.value * 1000;
              d.unit = "W";
            }
            break;
          }
        }
        out.push(d);
      }
      return out;
    },
    async command(id, cmd) {
      const domain = id.split(".")[0];
      const call = (service: string, data: Record<string, unknown> = {}) =>
        api(`/services/${domain}/${service}`, { method: "POST", body: JSON.stringify({ entity_id: id, ...data }) });
      switch (cmd.action) {
        case "toggle":
          return void (await call("toggle"));
        case "turn_on":
          return void (await call("turn_on"));
        case "turn_off":
          return void (await call("turn_off"));
        case "level":
          if (domain === "light") return void (await call("turn_on", { brightness_pct: cmd.value }));
          if (domain === "cover") return void (await call("set_cover_position", { position: cmd.value }));
          if (domain === "media_player") return void (await call("volume_set", { volume_level: cmd.value / 100 }));
          return;
        case "open":
          return void (await call("open_cover"));
        case "close":
          return void (await call("close_cover"));
        case "stop":
          return void (await call("stop_cover"));
        case "target_temp":
          return void (await call("set_temperature", { temperature: cmd.value }));
        case "play_pause":
          return void (await call("media_play_pause"));
        case "next":
          return void (await call("media_next_track"));
        case "previous":
          return void (await call("media_previous_track"));
        case "activate":
          return void (await call("turn_on"));
      }
    },
  };
}

/** Probeert de verbinding: is Home Assistant bereikbaar, aanvaardt het de token, en hoeveel toestellen zien we? */
export async function testHomeAssistant(baseUrl: string, token: string): Promise<{ ok: true; version: string | null; devices: number } | { ok: false; error: string }> {
  const base = baseUrl.replace(/\/+$/, "");
  try {
    const res = await fetch(`${base}/api/config`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (res.status === 401 || res.status === 403) return { ok: false, error: "Home Assistant is bereikbaar, maar weigert de token. Maak een nieuwe long-lived access token aan." };
    if (res.status === 404) return { ok: false, error: "Op dit adres draait geen Home Assistant (de API werd niet gevonden)." };
    if (!res.ok) return { ok: false, error: `Home Assistant antwoordde met ${res.status}.` };
    const config = (await res.json().catch(() => ({}))) as { version?: string };
    const devices = await homeAssistant(base, token).list();
    return { ok: true, version: config.version ?? null, devices: devices.length };
  } catch (err) {
    const name = err instanceof Error ? err.name : "";
    if (name === "TimeoutError" || name === "AbortError") return { ok: false, error: "Geen antwoord binnen 8 seconden. Klopt het adres en staat Home Assistant aan?" };
    const cause = err instanceof Error && err.cause instanceof Error ? err.cause.message : "";
    return { ok: false, error: `Home Assistant is niet bereikbaar op ${base}${cause ? ` (${cause})` : ""}.` };
  }
}
