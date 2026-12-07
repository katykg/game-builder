import type {
  BuildingSpec, Cartridge, Cost, EventSpec, EventType, GearEffect, GearSlot, GearSpec, ResourceId,
  Result, UnitRole, UnitSpec,
} from "./types";

type Range = readonly [number, number];

// Balance bounds every injected module must respect.
export const BOUNDS = {
  hp: [20, 500],
  speed: [1, 8],
  powerDraw: [5, 100],
  powerGen: [0, 60],
  tflops: [0, 20],
  vision: [1, 10],
  capacity: [1, 10],
  size: [1, 3],
  cost: [0, 200],
  minTotalCost: 4,
} as const;

export const GEAR_BOUNDS: Record<GearEffect, Range> = {
  tflops: [1, 15],
  mineRate: [5, 50],
  droneSpeed: [5, 50],
  vision: [1, 3],
  power: [5, 30],
};

export const EVENT_BOUNDS: Record<EventType, { magnitude: Range; duration: Range }> = {
  resource_surge: { magnitude: [1, 8], duration: [0, 0] },
  ion_storm: { magnitude: [10, 60], duration: [5, 120] },
  survey_pulse: { magnitude: [4, 20], duration: [0, 0] },
  overclock: { magnitude: [10, 100], duration: [5, 120] },
};

const ID = /^[a-z][a-z0-9_]{2,31}$/;
const HEX = /^#[0-9a-fA-F]{6}$/;
const ROLES: readonly UnitRole[] = ["miner", "scout"];
const SLOTS: readonly GearSlot[] = ["coat", "veil", "aux"];
const EFFECTS: readonly GearEffect[] = ["tflops", "mineRate", "droneSpeed", "vision", "power"];
const EVENTS: readonly EventType[] = ["resource_surge", "ion_storm", "survey_pulse", "overclock"];
const RES: readonly ResourceId[] = ["iron", "silicon", "aether"];

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);

class Reader {
  errors: string[] = [];
  constructor(private o: Rec, private path: string) {}

  num(key: string, [min, max]: Range, def?: number): number {
    const v = this.o[key];
    if (v === undefined || v === null) {
      if (def !== undefined) return def;
      this.errors.push(`${this.path}.${key} is required (${min}–${max})`);
      return min;
    }
    if (typeof v !== "number" || !Number.isFinite(v)) {
      this.errors.push(`${this.path}.${key} must be a number`);
      return min;
    }
    if (v < min || v > max) {
      this.errors.push(`${this.path}.${key} = ${v} is outside the safe range ${min}–${max}`);
    }
    return v;
  }

  int(key: string, range: Range, def?: number): number {
    const v = this.num(key, range, def);
    if (!Number.isInteger(v)) this.errors.push(`${this.path}.${key} must be a whole number`);
    return v;
  }

  str(key: string, max: number, def?: string): string {
    const v = this.o[key];
    if (typeof v !== "string" || v.trim() === "") {
      if (def !== undefined) return def;
      this.errors.push(`${this.path}.${key} is required`);
      return "";
    }
    return v.trim().slice(0, max);
  }

  id(): string {
    const v = this.o["id"];
    if (typeof v !== "string" || !ID.test(v)) {
      this.errors.push(`${this.path}.id must be snake_case, 3–32 chars (a-z, 0-9, _)`);
      return "";
    }
    return v;
  }

  oneOf<T extends string>(key: string, options: readonly T[], def?: T): T {
    const v = this.o[key];
    const hit = options.find((o) => o === v);
    if (hit) return hit;
    if (v === undefined && def !== undefined) return def;
    this.errors.push(`${this.path}.${key} must be one of: ${options.join(", ")}`);
    return options[0] as T;
  }

  color(def: string): string {
    const v = this.o["color"];
    return typeof v === "string" && HEX.test(v) ? v : def;
  }

  cost(): Cost {
    const raw = this.o["cost"];
    const out: Cost = { iron: 0, silicon: 0, aether: 0 };
    if (!isRec(raw)) {
      this.errors.push(`${this.path}.cost is required, e.g. {"iron":6,"silicon":4}`);
      return out;
    }
    const r = new Reader(raw, `${this.path}.cost`);
    for (const k of RES) out[k] = r.int(k, BOUNDS.cost, 0);
    this.errors.push(...r.errors);
    if (out.iron + out.silicon + out.aether < BOUNDS.minTotalCost) {
      this.errors.push(`${this.path}.cost must total at least ${BOUNDS.minTotalCost}`);
    }
    return out;
  }
}

function finish<T>(r: Reader, value: T): Result<T> {
  return r.errors.length ? { ok: false, errors: r.errors } : { ok: true, value };
}

export function validateUnit(raw: unknown, path = "unit"): Result<UnitSpec> {
  if (!isRec(raw)) return { ok: false, errors: [`${path} must be an object`] };
  const r = new Reader(raw, path);
  const role = r.oneOf("role", ROLES, "miner");
  const spec: UnitSpec = {
    id: r.id(),
    name: r.str("name", 24),
    role,
    hp: r.num("hp", BOUNDS.hp),
    speed: r.num("speed", BOUNDS.speed),
    powerDraw: r.num("powerDraw", BOUNDS.powerDraw),
    capacity: r.int("capacity", BOUNDS.capacity, role === "miner" ? 4 : 1),
    vision: r.int("vision", BOUNDS.vision, 4),
    cost: r.cost(),
    color: r.color(role === "miner" ? "#ffb238" : "#35e5ff"),
    description: r.str("description", 160, "Cartridge unit."),
    source: "cartridge",
  };
  return finish(r, spec);
}

export function validateBuilding(raw: unknown, path = "building"): Result<BuildingSpec> {
  if (!isRec(raw)) return { ok: false, errors: [`${path} must be an object`] };
  const r = new Reader(raw, path);
  const powerGen = r.num("powerGen", BOUNDS.powerGen, 0);
  const spec: BuildingSpec = {
    id: r.id(),
    name: r.str("name", 32),
    w: r.int("w", BOUNDS.size, 1),
    h: r.int("h", BOUNDS.size, 1),
    hp: r.num("hp", BOUNDS.hp),
    // Generators may skip powerDraw; every consumer must declare one inside the bounds.
    powerDraw: powerGen > 0 && raw["powerDraw"] === undefined ? 0 : r.num("powerDraw", BOUNDS.powerDraw),
    powerGen,
    tflops: r.num("tflops", BOUNDS.tflops, 0),
    vision: r.int("vision", BOUNDS.vision, 3),
    camera: raw["camera"] === true,
    cost: r.cost(),
    color: r.color("#35e5ff"),
    glyph: Array.from(r.str("glyph", 8, "◆")).slice(0, 2).join(""),
    description: r.str("description", 160, "Cartridge building."),
    source: "cartridge",
  };
  return finish(r, spec);
}

export function validateGear(raw: unknown, path = "gear"): Result<GearSpec> {
  if (!isRec(raw)) return { ok: false, errors: [`${path} must be an object`] };
  const r = new Reader(raw, path);
  const effect = r.oneOf("effect", EFFECTS);
  const spec: GearSpec = {
    id: r.id(),
    name: r.str("name", 40),
    slot: r.oneOf("slot", SLOTS, "aux"),
    effect,
    value: r.num("value", GEAR_BOUNDS[effect]),
    cost: r.cost(),
    color: r.color("#f5c542"),
    description: r.str("description", 160, "Cartridge gear."),
    source: "cartridge",
  };
  return finish(r, spec);
}

export function validateEvent(raw: unknown, path = "event"): Result<EventSpec> {
  if (!isRec(raw)) return { ok: false, errors: [`${path} must be an object`] };
  const r = new Reader(raw, path);
  const type = r.oneOf("type", EVENTS);
  const b = EVENT_BOUNDS[type];
  const spec: EventSpec = {
    id: r.id(),
    name: r.str("name", 40),
    type,
    magnitude: r.num("magnitude", b.magnitude),
    duration: b.duration[1] === 0 ? 0 : r.num("duration", b.duration),
    resource: r.oneOf("resource", RES, "iron"),
    message: r.str("message", 160, ""),
  };
  return finish(r, spec);
}

function list<T>(
  raw: unknown, key: string, fn: (v: unknown, path: string) => Result<T>, errors: string[],
): T[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) {
    errors.push(`${key} must be an array`);
    return [];
  }
  if (raw.length > 12) errors.push(`${key} holds more than 12 entries`);
  const out: T[] = [];
  raw.slice(0, 12).forEach((item: unknown, i) => {
    const res = fn(item, `${key}[${i}]`);
    if (res.ok) out.push(res.value);
    else errors.push(...res.errors);
  });
  return out;
}

/** Validates a whole cartridge. reservedIds are the built-in ids a cartridge may not replace. */
export function validateCartridge(raw: unknown, reservedIds: ReadonlySet<string>): Result<Cartridge> {
  if (!isRec(raw)) return { ok: false, errors: ["Cartridge must be a JSON object"] };
  const errors: string[] = [];
  const name = typeof raw["cartridge"] === "string" && raw["cartridge"].trim()
    ? raw["cartridge"].trim().slice(0, 40)
    : "untitled";
  const cart: Cartridge = {
    cartridge: name,
    units: list(raw["units"], "units", validateUnit, errors),
    buildings: list(raw["buildings"], "buildings", validateBuilding, errors),
    gear: list(raw["gear"], "gear", validateGear, errors),
    events: list(raw["events"], "events", validateEvent, errors),
  };
  const seen = new Set<string>();
  for (const s of [...cart.units, ...cart.buildings, ...cart.gear]) {
    if (!s.id) continue;
    if (reservedIds.has(s.id)) errors.push(`id "${s.id}" belongs to a built-in module`);
    if (seen.has(s.id)) errors.push(`id "${s.id}" is used twice in this cartridge`);
    seen.add(s.id);
  }
  if (!errors.length && seen.size + cart.events.length === 0) {
    errors.push("Cartridge is empty: add units, buildings, gear or events");
  }
  return errors.length ? { ok: false, errors } : { ok: true, value: cart };
}
