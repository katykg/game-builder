import type { Game } from "./game";
import type { BuildingSpec, Cartridge, EventSpec, GearSpec, Result, UnitSpec } from "./types";

/**
 * Universal agent hook: the only door external agents use to extend DEEPGRID at runtime.
 * Everything passes through the same validation as a pasted cartridge, so a bad spec is
 * rejected with a list of reasons instead of reaching the game.
 */
export interface DeepgridHook {
  version: string;
  registerUnit(spec: unknown): Result<UnitSpec>;
  registerBuilding(spec: unknown): Result<BuildingSpec>;
  registerGear(spec: unknown): Result<GearSpec>;
  triggerEvent(eventSpec: unknown): Result<EventSpec>;
  injectCartridge(cartridge: unknown): Result<Cartridge>;
  getTelemetrySummary(): ReturnType<Game["telemetry"]>;
  getHandshake(): string;
  listIds(): ReturnType<Game["ids"]>;
}

declare global {
  interface Window {
    DEEPGRID?: DeepgridHook;
  }
}

const idOf = (spec: unknown) =>
  typeof spec === "object" && spec !== null && typeof (spec as { id?: unknown }).id === "string"
    ? (spec as { id: string }).id
    : "module";

function single<T>(
  game: Game, key: "units" | "buildings" | "gear", spec: unknown,
): Result<T> {
  const res = game.injectCartridge({ cartridge: `api:${idOf(spec)}`, [key]: [spec] });
  if (!res.ok) return res;
  const value = res.value[key][0] as T | undefined;
  return value ? { ok: true, value } : { ok: false, errors: ["Nothing registered"] };
}

export function installAgentHook(game: Game) {
  const hook: DeepgridHook = {
    version: "1.0",
    registerUnit: (spec) => single<UnitSpec>(game, "units", spec),
    registerBuilding: (spec) => single<BuildingSpec>(game, "buildings", spec),
    registerGear: (spec) => single<GearSpec>(game, "gear", spec),
    triggerEvent: (eventSpec) => game.triggerEvent(eventSpec),
    injectCartridge: (cartridge) => game.injectCartridge(cartridge),
    getTelemetrySummary: () => game.telemetry(),
    getHandshake: () => game.handshake(),
    listIds: () => game.ids(),
  };
  window.DEEPGRID = Object.freeze(hook);
  return () => {
    if (window.DEEPGRID === hook) delete window.DEEPGRID;
  };
}
