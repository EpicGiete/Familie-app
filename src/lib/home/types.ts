// Gemeenschappelijk model voor alle toestellen, los van waar ze vandaan komen
// (Home Assistant met Qbus, Sonos, EMS ... of de ingebouwde simulator).

export type DeviceKind = "light" | "switch" | "cover" | "climate" | "media" | "scene" | "sensor";

export type Device = {
  id: string;
  kind: DeviceKind;
  name: string;
  room: string | null;
  available: boolean;
  /** Aan/uit (light, switch), open (cover), speelt (media). */
  on?: boolean;
  /** 0-100: helderheid (light), positie (cover, 100 = open), volume (media). */
  level?: number;
  dimmable?: boolean;
  /** Thermostaat */
  currentTemp?: number | null;
  targetTemp?: number | null;
  /** Sensor */
  value?: number | null;
  unit?: string | null;
  deviceClass?: string | null;
  /** Muziek */
  title?: string | null;
  artist?: string | null;
};

export type Command =
  | { action: "toggle" }
  | { action: "turn_on" }
  | { action: "turn_off" }
  | { action: "level"; value: number }
  | { action: "open" }
  | { action: "close" }
  | { action: "stop" }
  | { action: "target_temp"; value: number }
  | { action: "play_pause" }
  | { action: "next" }
  | { action: "previous" }
  | { action: "activate" };

/** Energiestromen in watt (positief = verbruik/afname). */
export type EnergySnapshot = {
  solarW: number | null;
  homeW: number | null;
  gridW: number | null; // positief = afname van het net, negatief = injectie
  batteryW: number | null; // positief = ontladen, negatief = laden
  batteryPct: number | null;
};

export type EnergyMapping = {
  solar?: string;
  home?: string;
  grid?: string;
  battery?: string;
  batteryPct?: string;
};

export interface HomeProvider {
  name: string;
  list(): Promise<Device[]>;
  command(id: string, cmd: Command): Promise<void>;
  /** Standaardkoppeling van sensoren aan energiestromen. */
  defaultEnergyMapping?(): EnergyMapping;
}
