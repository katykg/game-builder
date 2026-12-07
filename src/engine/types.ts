export type ResourceId = "iron" | "silicon" | "aether";
export const RESOURCES: readonly ResourceId[] = ["iron", "silicon", "aether"];
export type Cost = Record<ResourceId, number>;
export type Source = "core" | "cartridge";

export type UnitRole = "miner" | "scout";
export interface UnitSpec {
  id: string;
  name: string;
  role: UnitRole;
  hp: number;
  speed: number;
  powerDraw: number;
  capacity: number;
  vision: number;
  cost: Cost;
  color: string;
  description: string;
  source: Source;
}

export interface BuildingSpec {
  id: string;
  name: string;
  w: number;
  h: number;
  hp: number;
  powerDraw: number;
  powerGen: number;
  tflops: number;
  vision: number;
  camera: boolean;
  cost: Cost;
  color: string;
  glyph: string;
  description: string;
  source: Source;
}

export type GearSlot = "coat" | "veil" | "aux";
export type GearEffect = "tflops" | "mineRate" | "droneSpeed" | "vision" | "power";
export interface GearSpec {
  id: string;
  name: string;
  slot: GearSlot;
  effect: GearEffect;
  value: number;
  cost: Cost;
  color: string;
  description: string;
  source: Source;
}

export type EventType = "resource_surge" | "ion_storm" | "survey_pulse" | "overclock";
export interface EventSpec {
  id: string;
  name: string;
  type: EventType;
  magnitude: number;
  duration: number;
  resource: ResourceId;
  message: string;
}

export interface Cartridge {
  cartridge: string;
  units: UnitSpec[];
  buildings: BuildingSpec[];
  gear: GearSpec[];
  events: EventSpec[];
}

export type Result<T> = { ok: true; value: T } | { ok: false; errors: string[] };
