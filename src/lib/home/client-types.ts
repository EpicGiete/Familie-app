// Types die ook in de browser gebruikt worden (zonder servercode).
export type { Command, Device, EnergySnapshot } from "./types";
import type { Device, EnergySnapshot } from "./types";

export type HomeDevice = Device & { hidden: boolean; favorite: boolean; sort: number; originalName: string; originalRoom: string | null };
export type HomeState = { provider: string; error: string | null; devices: HomeDevice[]; energy: EnergySnapshot | null };
