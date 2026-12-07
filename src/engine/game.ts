import { CORE_BUILDINGS, CORE_GEAR, CORE_UNITS } from "./core";
import type {
  BuildingSpec, Cartridge, Cost, EventSpec, GearEffect, GearSlot, GearSpec, ResourceId, Result,
  UnitSpec,
} from "./types";
import { RESOURCES } from "./types";
import { BOUNDS, EVENT_BOUNDS, GEAR_BOUNDS, validateCartridge, validateEvent } from "./validate";

export const MAP = 64;
const SAVE_KEY = "deepgrid.save.v1";
const CART_KEY = "deepgrid.cartridges.v1";
const HOME = { x: 31, y: 31 };
const MAX_UNITS = 16;
const LINK_RANGE = 7;

export interface ResNode { id: string; res: ResourceId; x: number; y: number; amount: number }
export interface Building {
  uid: number; specId: string; tag: string; x: number; y: number; hp: number; powered: boolean;
}
export type Task =
  | { kind: "idle" }
  | { kind: "mine"; res: ResourceId }
  | { kind: "patrol" }
  | { kind: "recall" };
export interface Unit {
  uid: number; specId: string; name: string; x: number; y: number; hp: number; powered: boolean;
  task: Task; carryRes: ResourceId; carry: number; nodeId: string | null; timer: number; wp: number;
}
export type LogKind = "sys" | "ok" | "warn" | "err" | "user";
export interface LogEntry { id: number; text: string; kind: LogKind }
export type Modal = "studio" | "manual" | "synth" | null;
export interface Feed { key: string; label: string; x: number; y: number }
interface ActiveEffect { type: "ion_storm" | "overclock"; name: string; magnitude: number; until: number }

interface SaveState {
  time: number;
  res: Cost;
  handMined: { iron: number; silicon: number };
  explored: string;
  nodes: ResNode[];
  buildings: Building[];
  units: Unit[];
  booted: boolean;
  crafted: string[];
  equipped: Partial<Record<GearSlot, string>>;
  counters: Record<string, number>;
  uid: number;
}

export const RES_META: Record<ResourceId, { label: string; short: string; prefix: string; color: string }> = {
  iron: { label: "Iron", short: "Fe", prefix: "FE", color: "#ffb238" },
  silicon: { label: "Silicon", short: "Si", prefix: "SI", color: "#a66bff" },
  aether: { label: "Aether Crystal", short: "Ae", prefix: "AE", color: "#35e5ff" },
};

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const storage = (): Storage | null => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
};

export class Game {
  units = new Map<string, UnitSpec>();
  buildings = new Map<string, BuildingSpec>();
  gear = new Map<string, GearSpec>();
  cartridges: Cartridge[] = [];

  time = 0;
  res: Cost = { iron: 0, silicon: 0, aether: 0 };
  handMined = { iron: 0, silicon: 0 };
  explored = new Uint8Array(MAP * MAP);
  light = new Float32Array(MAP * MAP);
  lightVersion = 0;
  nodes: ResNode[] = [];
  placed: Building[] = [];
  drones: Unit[] = [];
  booted = false;
  crafted: string[] = [];
  equipped: Partial<Record<GearSlot, string>> = {};
  effects: ActiveEffect[] = [];
  logs: LogEntry[] = [];
  floaters: { x: number; y: number; text: string; color: string; born: number }[] = [];

  view = { x: 32, y: 32, zoom: 34 };
  ui = {
    placing: null as string | null,
    modal: null as Modal,
    cctv: "border",
    nv: false,
    flash: null as { x: number; y: number; until: number } | null,
  };
  stats = { gen: 0, demand: 0, used: 0, tflops: 0, aiOnline: false, brownout: false };
  version = 0;

  private counters: Record<string, number> = {};
  private uid = 1;
  private logId = 1;
  private listeners = new Set<() => void>();
  private nodeIndex = new Map<number, ResNode>();
  private lastMine = 0;
  private lightTimer = 0;
  private emitTimer = 0;
  private saveTimer = 0;

  constructor(opts: { load?: boolean } = {}) {
    this.loadCartridges(opts.load !== false);
    if (!(opts.load !== false && this.loadSave())) this.generate();
    this.indexNodes();
    this.recompute();
  }

  // ---------- subscriptions ----------
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  getVersion = () => this.version;
  emit() {
    this.version++;
    this.listeners.forEach((fn) => fn());
  }

  log(text: string, kind: LogKind = "sys") {
    this.logs.push({ id: this.logId++, text, kind });
    if (this.logs.length > 160) this.logs.splice(0, this.logs.length - 160);
  }

  // ---------- world ----------
  private generate() {
    const rnd = mulberry32(0xdee9 + Math.floor(Math.random() * 1e6));
    const taken = new Set<number>();
    const add = (res: ResourceId, x: number, y: number, lo: number, hi: number) => {
      if (x < 1 || y < 1 || x > MAP - 2 || y > MAP - 2) return;
      if (Math.abs(x - 31.5) < 3 && Math.abs(y - 31.5) < 3) return;
      const idx = y * MAP + x;
      if (taken.has(idx)) return;
      taken.add(idx);
      this.nodes.push({ id: this.nextTag(RES_META[res].prefix), res, x, y, amount: Math.round(lo + rnd() * (hi - lo)) });
    };
    const starters: [ResourceId, number, number][] = [
      ["iron", 27, 29], ["iron", 28, 30], ["iron", 36, 28], ["iron", 35, 35],
      ["silicon", 29, 26], ["silicon", 34, 37], ["silicon", 26, 34], ["silicon", 37, 31],
    ];
    for (const [res, x, y] of starters) add(res, x, y, 30, 50);
    const cluster = (res: ResourceId, count: number, minDist: number, lo: number, hi: number) => {
      for (let i = 0; i < count; i++) {
        let cx = 0;
        let cy = 0;
        for (let tries = 0; tries < 20; tries++) {
          cx = 3 + Math.floor(rnd() * (MAP - 6));
          cy = 3 + Math.floor(rnd() * (MAP - 6));
          if (Math.hypot(cx - 31.5, cy - 31.5) >= minDist) break;
        }
        const n = 2 + Math.floor(rnd() * 3);
        for (let k = 0; k < n; k++) {
          add(res, cx + Math.floor(rnd() * 3) - 1, cy + Math.floor(rnd() * 3) - 1, lo, hi);
        }
      }
    };
    cluster("iron", 16, 9, 30, 60);
    cluster("silicon", 12, 9, 20, 45);
    cluster("aether", 8, 12, 10, 25);
    this.placed.push({
      uid: this.uid++, specId: "mainframe", tag: "CORE-1", x: HOME.x, y: HOME.y, hp: 180, powered: true,
    });
    this.log("DEEPGRID // cold start. Mainframe damaged, ARK-OS offline.", "warn");
    this.log("Click the glowing amber Iron and violet Silicon nodes to mine them by hand.");
  }

  private indexNodes() {
    this.nodeIndex.clear();
    for (const n of this.nodes) this.nodeIndex.set(n.y * MAP + n.x, n);
  }

  nodeAt(x: number, y: number) {
    return this.nodeIndex.get(y * MAP + x);
  }
  nodeById(id: string) {
    return this.nodes.find((n) => n.id === id);
  }
  buildingAt(x: number, y: number) {
    return this.placed.find((b) => {
      const s = this.buildings.get(b.specId);
      return !!s && x >= b.x && y >= b.y && x < b.x + s.w && y < b.y + s.h;
    });
  }
  unitNear(wx: number, wy: number) {
    return this.drones.find((u) => Math.hypot(u.x - wx, u.y - wy) < 0.6);
  }
  isLit(x: number, y: number) {
    return (this.light[y * MAP + x] ?? 0) > 0.01;
  }
  isExplored(x: number, y: number) {
    return x >= 0 && y >= 0 && x < MAP && y < MAP && this.explored[y * MAP + x] === 1;
  }

  private nextTag(prefix: string) {
    const n = (this.counters[prefix] ?? 0) + 1;
    this.counters[prefix] = n;
    return `${prefix}-${String(n).padStart(2, "0")}`;
  }

  private removeNode(node: ResNode) {
    this.nodes = this.nodes.filter((n) => n !== node);
    this.indexNodes();
    this.log(`#${node.id} depleted.`, "warn");
  }

  // ---------- derived state ----------
  has(specId: string) {
    return this.placed.some((b) => b.specId === specId);
  }
  hasPowered(specId: string) {
    return this.placed.some((b) => b.specId === specId && b.powered);
  }
  gearActive() {
    return this.hasPowered("synth_pod");
  }
  gearBonus(effect: GearEffect) {
    if (!this.gearActive()) return 0;
    let sum = 0;
    for (const id of Object.values(this.equipped)) {
      const g = id ? this.gear.get(id) : undefined;
      if (g && g.effect === effect) sum += g.value;
    }
    return sum;
  }
  private effect(type: ActiveEffect["type"]) {
    let m = 0;
    for (const e of this.effects) if (e.type === type) m = Math.max(m, e.magnitude);
    return m;
  }

  /** Progress through the four bootstrap steps. */
  steps() {
    return [
      {
        label: "Hand-mine 5 Iron & 3 Silicon",
        detail: `Iron ${Math.min(this.handMined.iron, 5)}/5 · Silicon ${Math.min(this.handMined.silicon, 3)}/3`,
        done: this.handMined.iron >= 5 && this.handMined.silicon >= 3,
      },
      { label: "Build Starter Power Cell", detail: "2×2 · costs 5 Iron, 3 Silicon", done: this.has("power_cell") },
      { label: "Boot ARK-OS", detail: "Click [sys.boot] in the terminal", done: this.booted },
      {
        label: "Build Drone Bay & Data Center Rack",
        detail: `${this.has("drone_bay") ? "✓" : "○"} Drone Bay · ${this.has("data_rack") ? "✓" : "○"} Rack (+10 TFLOPS)`,
        done: this.has("drone_bay") && this.has("data_rack"),
      },
    ];
  }

  private recomputePower() {
    let gen = this.gearBonus("power");
    for (const b of this.placed) gen += this.buildings.get(b.specId)?.powerGen ?? 0;
    gen = Math.round(gen * (1 - this.effect("ion_storm") / 100));
    let left = gen;
    let demand = 0;
    let off = false;
    for (const b of this.placed) {
      const d = this.buildings.get(b.specId)?.powerDraw ?? 0;
      demand += d;
      b.powered = d <= left;
      if (b.powered) left -= d;
      else off = true;
    }
    for (const u of this.drones) {
      const d = this.units.get(u.specId)?.powerDraw ?? 0;
      demand += d;
      u.powered = this.booted && d <= left;
      if (d <= left) left -= d;
      else off = true;
    }
    let tflops = this.gearBonus("tflops");
    for (const b of this.placed) if (b.powered) tflops += this.buildings.get(b.specId)?.tflops ?? 0;
    if (off && !this.stats.brownout) {
      this.log("BROWNOUT // demand exceeds supply. Build another power source.", "err");
    }
    this.stats = {
      gen, demand, used: gen - left, tflops,
      aiOnline: this.booted && this.hasPowered("drone_bay") && tflops >= 10,
      brownout: off,
    };
  }

  private recomputeLight() {
    this.light.fill(0);
    const bonus = this.gearBonus("vision");
    const add = (cx: number, cy: number, r: number) => {
      const x0 = Math.max(0, Math.floor(cx - r));
      const x1 = Math.min(MAP - 1, Math.ceil(cx + r));
      const y0 = Math.max(0, Math.floor(cy - r));
      const y1 = Math.min(MAP - 1, Math.ceil(cy + r));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
          if (d > r) continue;
          const idx = y * MAP + x;
          this.explored[idx] = 1;
          const l = d < r * 0.5 ? 1 : 1 - ((d - r * 0.5) / (r * 0.5)) * 0.75;
          if (l > (this.light[idx] ?? 0)) this.light[idx] = l;
        }
      }
    };
    for (const b of this.placed) {
      const s = this.buildings.get(b.specId);
      if (!s) continue;
      add(b.x + s.w / 2, b.y + s.h / 2, (b.powered ? s.vision : Math.min(2, s.vision)) + bonus);
    }
    for (const u of this.drones) add(u.x, u.y, (this.units.get(u.specId)?.vision ?? 3) + bonus);
    this.lightVersion++;
  }

  recompute() {
    this.recomputePower();
    this.recomputeLight();
  }

  // ---------- loop ----------
  tick(dt: number) {
    this.time += dt;
    if (this.effects.length) {
      const before = this.effects.length;
      this.effects = this.effects.filter((e) => e.until > this.time);
      if (this.effects.length !== before) this.log("EVENT // conditions back to normal.", "ok");
    }
    this.recomputePower();
    for (const u of this.drones) this.updateUnit(u, dt);
    this.floaters = this.floaters.filter((f) => this.time - f.born < 1);
    this.lightTimer += dt;
    if (this.lightTimer > 0.1) {
      this.lightTimer = 0;
      this.recomputeLight();
    }
    this.emitTimer += dt;
    if (this.emitTimer > 0.2) {
      this.emitTimer = 0;
      this.emit();
    }
    this.saveTimer += dt;
    if (this.saveTimer > 6) {
      this.saveTimer = 0;
      this.save();
    }
  }

  private dropoff(u: Unit) {
    let best = { x: HOME.x + 1, y: HOME.y + 1 };
    let bd = Math.hypot(best.x - u.x, best.y - u.y);
    for (const b of this.placed) {
      if (b.specId !== "drone_bay") continue;
      const d = Math.hypot(b.x + 1 - u.x, b.y + 1 - u.y);
      if (d < bd) {
        bd = d;
        best = { x: b.x + 1, y: b.y + 1 };
      }
    }
    return best;
  }

  patrolRing() {
    let r = 9;
    for (const b of this.placed) r = Math.max(r, Math.hypot(b.x - 31.5, b.y - 31.5) + 7);
    r = Math.min(r, 29);
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      pts.push({ x: 32 + Math.cos(a) * r, y: 32 + Math.sin(a) * r });
    }
    return pts;
  }

  private nearestNode(res: ResourceId, x: number, y: number) {
    let best: ResNode | undefined;
    let bd = Infinity;
    for (const n of this.nodes) {
      if (n.res !== res || !this.isExplored(n.x, n.y)) continue;
      const d = Math.hypot(n.x + 0.5 - x, n.y + 0.5 - y);
      if (d < bd) {
        bd = d;
        best = n;
      }
    }
    return best;
  }

  private updateUnit(u: Unit, dt: number) {
    const spec = this.units.get(u.specId);
    if (!spec || !u.powered || u.task.kind === "idle") return;
    const speed = spec.speed * 0.6 * (1 + this.gearBonus("droneSpeed") / 100) * (1 + this.effect("overclock") / 100);
    const moveTo = (tx: number, ty: number) => {
      const dx = tx - u.x;
      const dy = ty - u.y;
      const d = Math.hypot(dx, dy);
      const step = speed * dt;
      if (d <= Math.max(step, 0.05)) {
        u.x = tx;
        u.y = ty;
        return true;
      }
      u.x += (dx / d) * step;
      u.y += (dy / d) * step;
      return false;
    };
    const haul = () => {
      const h = this.dropoff(u);
      if (!moveTo(h.x, h.y)) return false;
      if (u.carry > 0) {
        this.res[u.carryRes] += u.carry;
        this.floaters.push({
          x: u.x, y: u.y, text: `+${u.carry} ${RES_META[u.carryRes].short}`,
          color: RES_META[u.carryRes].color, born: this.time,
        });
        u.carry = 0;
      }
      return true;
    };
    if (u.task.kind === "recall") {
      if (haul()) u.task = { kind: "idle" };
      return;
    }
    if (u.task.kind === "patrol") {
      const pts = this.patrolRing();
      const p = pts[u.wp % pts.length];
      if (p && moveTo(p.x, p.y)) u.wp = (u.wp + 1) % pts.length;
      return;
    }
    const res = u.task.res;
    if (u.carry >= spec.capacity || (u.carry > 0 && u.carryRes !== res)) {
      haul();
      return;
    }
    let node = u.nodeId ? this.nodeById(u.nodeId) : undefined;
    if (!node || node.res !== res) {
      node = this.nearestNode(res, u.x, u.y);
      u.nodeId = node?.id ?? null;
      u.timer = 0;
    }
    if (!node) {
      if (u.carry > 0) {
        haul();
        return;
      }
      this.log(`@${u.name}: no known ${RES_META[res].label} nodes. Send a patrol to explore.`, "warn");
      u.task = { kind: "idle" };
      return;
    }
    if (moveTo(node.x + 0.5, node.y + 0.5)) {
      u.timer += dt * (1 + this.gearBonus("mineRate") / 100);
      if (u.timer >= 1.2) {
        u.timer = 0;
        node.amount--;
        u.carry++;
        u.carryRes = res;
        if (node.amount <= 0) this.removeNode(node);
      }
    }
  }

  // ---------- player actions ----------
  canAfford(cost: Cost) {
    return RESOURCES.every((r) => this.res[r] >= cost[r]);
  }
  private pay(cost: Cost) {
    for (const r of RESOURCES) this.res[r] -= cost[r];
  }

  handMine(node: ResNode) {
    const now = performance.now();
    if (now - this.lastMine < 140) return false;
    if (!this.isLit(node.x, node.y)) return false;
    this.lastMine = now;
    node.amount--;
    this.res[node.res]++;
    if (node.res !== "aether") this.handMined[node.res]++;
    this.floaters.push({
      x: node.x + 0.5, y: node.y + 0.2, text: `+1 ${RES_META[node.res].short}`,
      color: RES_META[node.res].color, born: this.time,
    });
    if (node.amount <= 0) this.removeNode(node);
    const s = this.steps();
    if (s[0]?.done && this.handMined.iron + this.handMined.silicon === 8) {
      this.log("Stockpile ready. Build a Starter Power Cell from the build menu.", "ok");
    }
    this.emit();
    return true;
  }

  /** Returns why a building can't go here, or null when it can. */
  placeBlocker(specId: string, x: number, y: number): string | null {
    const s = this.buildings.get(specId);
    if (!s || specId === "mainframe") return "Unknown building";
    if (specId !== "power_cell" && !this.booted) return "Boot ARK-OS first";
    if (!this.canAfford(s.cost)) return "Not enough resources";
    let near = false;
    for (let dy = 0; dy < s.h; dy++) {
      for (let dx = 0; dx < s.w; dx++) {
        const tx = x + dx;
        const ty = y + dy;
        if (tx < 0 || ty < 0 || tx >= MAP || ty >= MAP) return "Outside the grid";
        if (!this.isExplored(tx, ty)) return "Unexplored ground";
        if (this.nodeAt(tx, ty)) return "Resource node in the way";
        if (this.buildingAt(tx, ty)) return "Space occupied";
      }
    }
    for (const b of this.placed) {
      const bs = this.buildings.get(b.specId);
      if (!bs) continue;
      const d = Math.hypot(b.x + bs.w / 2 - (x + s.w / 2), b.y + bs.h / 2 - (y + s.h / 2));
      if (d <= LINK_RANGE) near = true;
    }
    return near ? null : `Too far from the grid (max ${LINK_RANGE} tiles)`;
  }

  place(specId: string, x: number, y: number) {
    const why = this.placeBlocker(specId, x, y);
    const s = this.buildings.get(specId);
    if (why || !s) {
      this.log(`Cannot build: ${why ?? "unknown"}.`, "err");
      this.emit();
      return false;
    }
    this.pay(s.cost);
    const prefix = s.camera ? "CAM" : s.id.replace(/[^a-z]/g, "").slice(0, 3).toUpperCase() || "BLD";
    const b: Building = { uid: this.uid++, specId, tag: this.nextTag(prefix), x, y, hp: s.hp, powered: false };
    this.placed.push(b);
    this.ui.placing = null;
    this.log(`${s.name} online at ${x},${y}${s.camera ? ` — feed !${b.tag}` : ""}.`, "ok");
    if (specId === "power_cell" && !this.booted) {
      this.log("Power restored. Run [sys.boot] to start ARK-OS.", "ok");
    }
    if (specId === "drone_bay" && this.placed.filter((p) => p.specId === "drone_bay").length === 1) {
      this.spawnUnit("scarab", b.x + 1, b.y + 1);
    }
    if (s.camera) this.ui.cctv = `cam:${b.uid}`;
    this.recompute();
    if (this.steps().every((st) => st.done) && (specId === "drone_bay" || specId === "data_rack")) {
      this.log(
        this.stats.aiOnline
          ? "AI core online. Type plain orders, e.g. “mine iron”, or use the quick chips."
          : "AI core installed but underpowered. Add power to bring it online.",
        "ok",
      );
    }
    this.save();
    this.emit();
    return true;
  }

  private spawnUnit(specId: string, x: number, y: number) {
    const s = this.units.get(specId);
    if (!s) return;
    const key = `u:${specId}`;
    const n = (this.counters[key] ?? 0) + 1;
    this.counters[key] = n;
    const name = `${s.name.replace(/[^A-Za-z0-9]/g, "") || "Unit"}-${n}`;
    this.drones.push({
      uid: this.uid++, specId, name, x: x + (Math.random() - 0.5), y: y + (Math.random() - 0.5),
      hp: s.hp, powered: false, task: { kind: "idle" }, carryRes: "iron", carry: 0, nodeId: null,
      timer: 0, wp: Math.floor(Math.random() * 12),
    });
    this.log(`@${name} fabricated. Awaiting orders.`, "ok");
  }

  fabricate(specId: string) {
    const s = this.units.get(specId);
    const bay = this.placed.find((b) => b.specId === "drone_bay" && b.powered);
    let why: string | null = null;
    if (!s) why = "unknown unit";
    else if (!bay) why = "needs a powered Drone Bay";
    else if (this.drones.length >= MAX_UNITS) why = `fleet limit of ${MAX_UNITS} reached`;
    else if (!this.canAfford(s.cost)) why = "not enough resources";
    if (why || !s || !bay) {
      this.log(`Cannot fabricate: ${why ?? "unknown"}.`, "err");
      this.emit();
      return false;
    }
    this.pay(s.cost);
    this.spawnUnit(specId, bay.x + 1, bay.y + 1);
    this.recompute();
    this.emit();
    return true;
  }

  boot() {
    if (this.booted) {
      this.log("ARK-OS already running.");
    } else if (this.stats.gen <= 0) {
      this.log("sys.boot failed: no power. Build a Starter Power Cell first.", "err");
    } else {
      this.booted = true;
      const core = this.placed.find((b) => b.specId === "mainframe");
      if (core) core.hp = 500;
      this.log("ARK-OS v0.9 // kernel restored. Mainframe repaired.", "ok");
      this.log("New blueprints unlocked: Drone Bay, Data Center Rack, Camera Pylon, Synth Pod.");
      this.recompute();
      this.save();
    }
    this.emit();
  }

  assign(units: Unit[], task: Task) {
    for (const u of units) {
      u.task = task;
      u.nodeId = null;
      u.timer = 0;
    }
  }

  craft(gearId: string) {
    const g = this.gear.get(gearId);
    if (!g || this.crafted.includes(gearId)) return false;
    if (!this.canAfford(g.cost)) {
      this.log(`Cannot craft ${g.name}: not enough resources.`, "err");
      this.emit();
      return false;
    }
    this.pay(g.cost);
    this.crafted.push(gearId);
    this.equipped[g.slot] = gearId;
    this.log(`${g.name} crafted and fitted to the Synth.`, "ok");
    this.recompute();
    this.save();
    this.emit();
    return true;
  }

  toggleEquip(gearId: string) {
    const g = this.gear.get(gearId);
    if (!g || !this.crafted.includes(gearId)) return;
    if (this.equipped[g.slot] === gearId) delete this.equipped[g.slot];
    else this.equipped[g.slot] = gearId;
    this.recompute();
    this.emit();
  }

  // ---------- camera and CCTV ----------
  focusOn(x: number, y: number) {
    this.view.x = x;
    this.view.y = y;
    this.ui.flash = { x, y, until: this.time + 1.6 };
  }

  feeds(): Feed[] {
    const out: Feed[] = [];
    if (!this.booted) return out;
    for (const b of this.placed) {
      const s = this.buildings.get(b.specId);
      if (s?.camera && b.powered) out.push({ key: `cam:${b.uid}`, label: b.tag, x: b.x + s.w / 2, y: b.y + s.h / 2 });
    }
    for (const u of this.drones) out.push({ key: `unit:${u.uid}`, label: u.name, x: u.x, y: u.y });
    const ring = this.patrolRing();
    const r = Math.hypot((ring[0]?.x ?? 41) - 32, (ring[0]?.y ?? 32) - 32);
    const a = this.time * 0.12;
    out.push({ key: "border", label: "BORDER RECON", x: 32 + Math.cos(a) * r, y: 32 + Math.sin(a) * r });
    return out;
  }

  currentFeed(): Feed | undefined {
    const feeds = this.feeds();
    return feeds.find((f) => f.key === this.ui.cctv) ?? feeds[feeds.length - 1];
  }

  cycleFeed(dir: number) {
    const feeds = this.feeds();
    if (!feeds.length) return;
    const cur = this.currentFeed();
    const i = feeds.findIndex((f) => f.key === cur?.key);
    const next = feeds[(i + dir + feeds.length) % feeds.length];
    if (next) this.ui.cctv = next.key;
    this.emit();
  }

  /** Handles a clicked @Bot, #Node or !CAM link. */
  followLink(token: string) {
    const body = token.slice(1);
    if (token.startsWith("@")) {
      const u = this.drones.find((d) => d.name.toLowerCase() === body.toLowerCase());
      if (!u) return this.log(`${token} is no longer in service.`, "warn");
      this.focusOn(u.x, u.y);
      this.ui.cctv = `unit:${u.uid}`;
    } else if (token.startsWith("#")) {
      const n = this.nodeById(body.toUpperCase());
      if (!n) return this.log(`${token} is depleted or unknown.`, "warn");
      this.focusOn(n.x + 0.5, n.y + 0.5);
    } else if (token.startsWith("!")) {
      const b = this.placed.find((p) => p.tag === body.toUpperCase());
      if (!b) return this.log(`${token} has no signal.`, "warn");
      this.ui.cctv = `cam:${b.uid}`;
      this.focusOn(b.x + 0.5, b.y + 0.5);
    }
    this.emit();
  }

  // ---------- cartridges ----------
  private rebuildRegistry() {
    this.units.clear();
    this.buildings.clear();
    this.gear.clear();
    for (const s of CORE_UNITS) this.units.set(s.id, s);
    for (const s of CORE_BUILDINGS) this.buildings.set(s.id, s);
    for (const s of CORE_GEAR) this.gear.set(s.id, s);
    for (const c of this.cartridges) {
      for (const s of c.units) this.units.set(s.id, s);
      for (const s of c.buildings) this.buildings.set(s.id, s);
      for (const s of c.gear) this.gear.set(s.id, s);
    }
  }

  private coreIds() {
    return new Set([...CORE_UNITS, ...CORE_BUILDINGS, ...CORE_GEAR].map((s) => s.id));
  }

  private loadCartridges(fromStorage: boolean) {
    this.rebuildRegistry();
    if (!fromStorage) return;
    try {
      const raw: unknown = JSON.parse(storage()?.getItem(CART_KEY) ?? "[]");
      if (!Array.isArray(raw)) return;
      const reserved = this.coreIds();
      for (const item of raw as unknown[]) {
        const res = validateCartridge(item, reserved);
        if (res.ok) this.cartridges.push({ ...res.value, events: [] });
      }
      this.rebuildRegistry();
    } catch {
      /* corrupted storage: start without cartridges */
    }
  }

  private saveCartridges() {
    try {
      storage()?.setItem(CART_KEY, JSON.stringify(this.cartridges));
    } catch {
      /* storage full or blocked */
    }
  }

  /** Validates a cartridge and adds its modules to the live game. */
  injectCartridge(raw: unknown): Result<Cartridge> {
    const res = validateCartridge(raw, this.coreIds());
    if (!res.ok) {
      this.log(`Cartridge rejected: ${res.errors.length} problem(s).`, "err");
      this.emit();
      return res;
    }
    const cart = res.value;
    this.cartridges = this.cartridges.filter((c) => c.cartridge !== cart.cartridge);
    this.cartridges.push({ ...cart, events: [] });
    this.rebuildRegistry();
    this.saveCartridges();
    const parts = [
      cart.units.length && `${cart.units.length} unit(s)`,
      cart.buildings.length && `${cart.buildings.length} building(s)`,
      cart.gear.length && `${cart.gear.length} gear`,
      cart.events.length && `${cart.events.length} event(s)`,
    ].filter(Boolean);
    this.log(`Cartridge “${cart.cartridge}” injected: ${parts.join(", ")}.`, "ok");
    for (const e of cart.events) this.runEvent(e);
    this.recompute();
    this.emit();
    return res;
  }

  removeCartridge(name: string) {
    this.cartridges = this.cartridges.filter((c) => c.cartridge !== name);
    this.rebuildRegistry();
    this.placed = this.placed.filter((b) => this.buildings.has(b.specId));
    this.drones = this.drones.filter((u) => this.units.has(u.specId));
    this.crafted = this.crafted.filter((id) => this.gear.has(id));
    for (const slot of Object.keys(this.equipped) as GearSlot[]) {
      const id = this.equipped[slot];
      if (id && !this.gear.has(id)) delete this.equipped[slot];
    }
    if (this.ui.placing && !this.buildings.has(this.ui.placing)) this.ui.placing = null;
    this.saveCartridges();
    this.log(`Cartridge “${name}” ejected.`, "warn");
    this.recompute();
    this.emit();
  }

  triggerEvent(raw: unknown): Result<EventSpec> {
    const res = validateEvent(raw);
    if (res.ok) {
      this.runEvent(res.value);
      this.recompute();
    }
    this.emit();
    return res;
  }

  private runEvent(e: EventSpec) {
    let note = "";
    if (e.type === "resource_surge") {
      const made: ResNode[] = [];
      for (let tries = 0; tries < 200 && made.length < e.magnitude; tries++) {
        const a = Math.random() * Math.PI * 2;
        const r = 4 + Math.random() * 10;
        const x = Math.round(31.5 + Math.cos(a) * r);
        const y = Math.round(31.5 + Math.sin(a) * r);
        if (x < 1 || y < 1 || x > MAP - 2 || y > MAP - 2) continue;
        if (this.nodeAt(x, y) || this.buildingAt(x, y)) continue;
        const node: ResNode = {
          id: this.nextTag(RES_META[e.resource].prefix), res: e.resource, x, y,
          amount: 15 + Math.floor(Math.random() * 20),
        };
        this.nodes.push(node);
        this.nodeIndex.set(y * MAP + x, node);
        this.explored[y * MAP + x] = 1;
        made.push(node);
      }
      note = `${made.length} ${RES_META[e.resource].label} node(s) surfaced${made[0] ? ` near #${made[0].id}` : ""}.`;
    } else if (e.type === "survey_pulse") {
      for (let y = 0; y < MAP; y++) {
        for (let x = 0; x < MAP; x++) {
          if (Math.hypot(x - 31.5, y - 31.5) <= e.magnitude) this.explored[y * MAP + x] = 1;
        }
      }
      note = `Terrain charted out to ${e.magnitude} tiles.`;
    } else {
      this.effects.push({ type: e.type, name: e.name, magnitude: e.magnitude, until: this.time + e.duration });
      note = e.type === "ion_storm"
        ? `Power generation −${e.magnitude}% for ${e.duration}s.`
        : `Drone speed +${e.magnitude}% for ${e.duration}s.`;
    }
    this.log(`EVENT // ${e.name}: ${e.message ? `${e.message} ` : ""}${note}`, "warn");
  }

  // ---------- telemetry ----------
  telemetry() {
    const count = (items: { specId: string }[]) => {
      const out: Record<string, number> = {};
      for (const i of items) out[i.specId] = (out[i.specId] ?? 0) + 1;
      return out;
    };
    const nodes: Record<ResourceId, number> = { iron: 0, silicon: 0, aether: 0 };
    for (const n of this.nodes) nodes[n.res] += n.amount;
    let seen = 0;
    for (const e of this.explored) seen += e;
    return {
      t: Math.round(this.time),
      step: this.steps().filter((s) => s.done).length,
      booted: this.booted,
      ai: this.stats.aiOnline,
      res: { ...this.res },
      power: { gen: this.stats.gen, demand: this.stats.demand },
      tflops: this.stats.tflops,
      explored: Math.round((seen / (MAP * MAP)) * 100),
      buildings: count(this.placed),
      units: count(this.drones),
      oreLeft: nodes,
      gear: Object.values(this.equipped).filter(Boolean),
      cartridges: this.cartridges.map((c) => c.cartridge),
    };
  }

  ids() {
    return {
      units: [...this.units.keys()],
      buildings: [...this.buildings.keys()],
      gear: [...this.gear.keys()],
    };
  }

  /** Compact prompt a player pastes into any LLM to get a valid cartridge back. */
  handshake() {
    const ids = this.ids();
    const r = (b: readonly [number, number]) => `${b[0]}-${b[1]}`;
    const gearB = Object.entries(GEAR_BOUNDS).map(([k, v]) => `${k} ${r(v)}`).join(", ");
    const evB = Object.entries(EVENT_BOUNDS)
      .map(([k, v]) => `${k}(magnitude ${r(v.magnitude)}${v.duration[1] ? `, duration ${r(v.duration)}s` : ""})`)
      .join("; ");
    return [
      "DEEPGRID AGENT HANDSHAKE v1",
      "You design modules for DEEPGRID, a 2D top-down sci-fi automation game (drones mine Iron/Silicon/Aether, buildings need power, racks add TFLOPS).",
      "Reply with ONE JSON object only — no prose, no markdown fences.",
      `TELEMETRY: ${JSON.stringify(this.telemetry())}`,
      `TAKEN_IDS: units=[${ids.units.join(",")}] buildings=[${ids.buildings.join(",")}] gear=[${ids.gear.join(",")}]`,
      "SCHEMA:",
      '{"cartridge":"short_name",',
      ' "units":[{"id":"snake_case","name":"str","role":"miner|scout","hp":n,"speed":n,"powerDraw":n,"capacity":int,"vision":int,"cost":{"iron":int,"silicon":int,"aether":int},"color":"#rrggbb","description":"str"}],',
      ' "buildings":[{"id":"snake_case","name":"str","w":int,"h":int,"hp":n,"powerDraw":n,"powerGen":n,"tflops":n,"vision":int,"camera":bool,"cost":{...},"color":"#rrggbb","glyph":"1 char","description":"str"}],',
      ' "gear":[{"id":"snake_case","name":"str","slot":"coat|veil|aux","effect":"tflops|mineRate|droneSpeed|vision|power","value":n,"cost":{...},"color":"#rrggbb","description":"str"}],',
      ' "events":[{"id":"snake_case","name":"str","type":"resource_surge|ion_storm|survey_pulse|overclock","magnitude":n,"duration":n,"resource":"iron|silicon|aether","message":"str"}]}',
      `BOUNDS: hp ${r(BOUNDS.hp)}; speed ${r(BOUNDS.speed)}; powerDraw ${r(BOUNDS.powerDraw)} (may be omitted only when powerGen>0); powerGen ${r(BOUNDS.powerGen)}; tflops ${r(BOUNDS.tflops)}; vision ${r(BOUNDS.vision)}; capacity ${r(BOUNDS.capacity)}; w,h ${r(BOUNDS.size)}; each cost ${r(BOUNDS.cost)}, total >= ${BOUNDS.minTotalCost}.`,
      `GEAR value by effect: ${gearB}.`,
      `EVENTS: ${evB}.`,
      "RULES: ids must be new, snake_case, 3-32 chars. Out-of-range stats are rejected. All four arrays are optional; max 12 entries each. Keep it balanced against the telemetry.",
    ].join("\n");
  }

  // ---------- persistence ----------
  save() {
    const state: SaveState = {
      time: this.time, res: this.res, handMined: this.handMined, explored: Array.from(this.explored).join(""),
      nodes: this.nodes, buildings: this.placed, units: this.drones, booted: this.booted,
      crafted: this.crafted, equipped: this.equipped, counters: this.counters, uid: this.uid,
    };
    try {
      storage()?.setItem(SAVE_KEY, JSON.stringify(state));
    } catch {
      /* storage full or blocked */
    }
  }

  private loadSave() {
    try {
      const text = storage()?.getItem(SAVE_KEY);
      if (!text) return false;
      const s = JSON.parse(text) as SaveState;
      if (!Array.isArray(s.buildings) || typeof s.explored !== "string" || s.explored.length !== MAP * MAP) return false;
      this.time = s.time;
      this.res = s.res;
      this.handMined = s.handMined;
      for (let i = 0; i < s.explored.length; i++) this.explored[i] = s.explored[i] === "1" ? 1 : 0;
      this.nodes = s.nodes;
      this.placed = s.buildings.filter((b) => this.buildings.has(b.specId));
      this.drones = s.units.filter((u) => this.units.has(u.specId));
      this.booted = s.booted;
      this.crafted = s.crafted.filter((id) => this.gear.has(id));
      this.equipped = s.equipped;
      this.counters = s.counters;
      this.uid = s.uid;
      this.log("Session restored from local memory.", "ok");
      if (!this.booted && this.has("power_cell")) this.log("Power is up. Run [sys.boot] to start ARK-OS.");
      return true;
    } catch {
      return false;
    }
  }

  /** Wipes the saved colony. Cartridges stay loaded. */
  static clearSave() {
    try {
      storage()?.removeItem(SAVE_KEY);
    } catch {
      /* nothing to clear */
    }
  }
}
