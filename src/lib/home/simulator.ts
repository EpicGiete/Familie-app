import type { Device, HomeProvider } from "./types";

// Een denkbeeldig huis om de app te testen tot de echte toestellen er zijn.
type SimDevice = Device & { sim?: "solar" | "home" | "grid" | "battery" | "batteryPct" | "temp" };

const g = globalThis as unknown as { simHouse?: SimDevice[] };

function initial(): SimDevice[] {
  const light = (id: string, name: string, room: string, dimmable = false): SimDevice => ({
    id: `light.${id}`, kind: "light", name, room, available: true, on: false, level: dimmable ? 70 : undefined, dimmable,
  });
  const cover = (id: string, name: string, room: string): SimDevice => ({
    id: `cover.${id}`, kind: "cover", name, room, available: true, level: 100, on: true,
  });
  const climate = (id: string, name: string, room: string, cur: number, target: number): SimDevice => ({
    id: `climate.${id}`, kind: "climate", name, room, available: true, currentTemp: cur, targetTemp: target, on: true,
  });
  return [
    light("woonkamer_plafond", "Plafond", "Woonkamer", true),
    light("woonkamer_staanlamp", "Staanlamp", "Woonkamer", true),
    light("keuken", "Keuken", "Keuken"),
    light("keuken_eiland", "Eiland", "Keuken", true),
    light("eetkamer", "Eettafel", "Eetkamer", true),
    light("hal", "Hal", "Hal"),
    light("slaapkamer_ouders", "Plafond", "Slaapkamer ouders", true),
    light("slaapkamer_feline", "Plafond", "Kamer Féline", true),
    light("slaapkamer_aurelie", "Plafond", "Kamer Aurélie", true),
    light("badkamer", "Badkamer", "Badkamer"),
    light("tuin", "Tuinverlichting", "Tuin"),
    { id: "switch.tuin_stopcontact", kind: "switch", name: "Stopcontact terras", room: "Tuin", available: true, on: false },
    cover("woonkamer", "Rolluik raam", "Woonkamer"),
    cover("keuken", "Rolluik", "Keuken"),
    cover("slaapkamer_ouders", "Rolluik", "Slaapkamer ouders"),
    climate("woonkamer", "Thermostaat", "Woonkamer", 20.5, 21),
    climate("badkamer", "Vloerverwarming", "Badkamer", 22, 22),
    climate("slaapkamer_ouders", "Thermostaat", "Slaapkamer ouders", 17.5, 18),
    { id: "media_player.sonos_woonkamer", kind: "media", name: "Sonos", room: "Woonkamer", available: true, on: false, level: 25, title: "Studio Brussel", artist: "Radio" },
    { id: "media_player.sonos_keuken", kind: "media", name: "Sonos", room: "Keuken", available: true, on: false, level: 20, title: null, artist: null },
    { id: "scene.goedemorgen", kind: "scene", name: "Goedemorgen", room: null, available: true },
    { id: "scene.film", kind: "scene", name: "Filmavond", room: null, available: true },
    { id: "scene.alles_uit", kind: "scene", name: "Alles uit", room: null, available: true },
    { id: "sensor.zon_vermogen", kind: "sensor", name: "Zonnepanelen", room: null, available: true, unit: "W", deviceClass: "power", sim: "solar" },
    { id: "sensor.huis_verbruik", kind: "sensor", name: "Verbruik huis", room: null, available: true, unit: "W", deviceClass: "power", sim: "home" },
    { id: "sensor.net_vermogen", kind: "sensor", name: "Net", room: null, available: true, unit: "W", deviceClass: "power", sim: "grid" },
    { id: "sensor.batterij_vermogen", kind: "sensor", name: "Thuisbatterij", room: null, available: true, unit: "W", deviceClass: "power", sim: "battery" },
    { id: "sensor.batterij_lading", kind: "sensor", name: "Lading batterij", room: null, available: true, unit: "%", deviceClass: "battery", sim: "batteryPct" },
  ];
}

function house() {
  g.simHouse ??= initial();
  return g.simHouse;
}

/** Energiewaarden die meebewegen met het uur van de dag en wat er aan staat. */
function updateEnergy(list: SimDevice[]) {
  const now = new Date();
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", timeZone: "Europe/Brussels" }).format(now)) + now.getMinutes() / 60;
  const solar = Math.max(0, Math.round(Math.sin(((hour - 7) / 10) * Math.PI) * 4200 + (Math.random() - 0.5) * 150));
  const lights = list.filter((d) => d.kind === "light" && d.on).length * 12;
  const music = list.filter((d) => d.kind === "media" && d.on).length * 15;
  const home = Math.round(380 + lights + music + (hour > 17 && hour < 21 ? 900 : 0) + Math.random() * 60);
  const pct = list.find((d) => d.sim === "batteryPct");
  const batPct = typeof pct?.value === "number" ? pct.value : 64;
  let battery = 0;
  const surplus = solar - home;
  if (surplus > 0 && batPct < 100) battery = -Math.min(surplus, 2500);
  else if (surplus < 0 && batPct > 10) battery = Math.min(-surplus, 2500);
  const grid = home - solar - battery;
  const newPct = Math.max(0, Math.min(100, batPct - battery / 10000 / 6));
  for (const d of list) {
    if (d.sim === "solar") d.value = solar;
    if (d.sim === "home") d.value = home;
    if (d.sim === "grid") d.value = Math.round(grid);
    if (d.sim === "battery") d.value = Math.round(battery);
    if (d.sim === "batteryPct") d.value = Math.round(newPct * 10) / 10;
  }
  for (const d of list) {
    if (d.kind === "climate" && d.currentTemp != null && d.targetTemp != null) {
      d.currentTemp = Math.round((d.currentTemp + (d.targetTemp - d.currentTemp) * 0.1) * 10) / 10;
    }
  }
}

export const simulator: HomeProvider = {
  name: "Simulator",
  async list() {
    const list = house();
    updateEnergy(list);
    return list.map(({ sim: _sim, ...d }) => d); // eslint-disable-line @typescript-eslint/no-unused-vars
  },
  async command(id, cmd) {
    const list = house();
    const d = list.find((x) => x.id === id);
    if (!d) throw new Error("Onbekend toestel");
    switch (cmd.action) {
      case "toggle":
        d.on = !d.on;
        if (d.kind === "cover") d.level = d.on ? 100 : 0;
        break;
      case "turn_on":
        d.on = true;
        break;
      case "turn_off":
        d.on = false;
        break;
      case "level":
        d.level = Math.max(0, Math.min(100, Math.round(cmd.value)));
        if (d.kind === "light") d.on = d.level > 0;
        if (d.kind === "cover") d.on = d.level > 0;
        break;
      case "open":
        d.level = 100;
        d.on = true;
        break;
      case "close":
        d.level = 0;
        d.on = false;
        break;
      case "stop":
        break;
      case "target_temp":
        d.targetTemp = Math.round(cmd.value * 2) / 2;
        break;
      case "play_pause":
        d.on = !d.on;
        if (d.on && !d.title) {
          d.title = "Gezinsplaylist";
          d.artist = "Spotify";
        }
        break;
      case "next":
      case "previous":
        d.title = cmd.action === "next" ? "Volgend nummer" : "Vorig nummer";
        break;
      case "activate":
        if (id === "scene.alles_uit") for (const x of list) if (x.kind === "light" || x.kind === "switch" || x.kind === "media") x.on = false;
        if (id === "scene.goedemorgen") {
          for (const x of list) if (x.kind === "cover") Object.assign(x, { level: 100, on: true });
          for (const x of list) if (x.id === "light.keuken" || x.id === "light.keuken_eiland") x.on = true;
        }
        if (id === "scene.film") {
          for (const x of list) if (x.kind === "light") x.on = x.id === "light.woonkamer_staanlamp";
          const st = list.find((x) => x.id === "light.woonkamer_staanlamp");
          if (st) st.level = 20;
          const c = list.find((x) => x.id === "cover.woonkamer");
          if (c) Object.assign(c, { level: 0, on: false });
        }
        break;
    }
  },
  defaultEnergyMapping: () => ({
    solar: "sensor.zon_vermogen",
    home: "sensor.huis_verbruik",
    grid: "sensor.net_vermogen",
    battery: "sensor.batterij_vermogen",
    batteryPct: "sensor.batterij_lading",
  }),
};
