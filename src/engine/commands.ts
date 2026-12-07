import type { Game, Unit } from "./game";
import { RES_META } from "./game";
import type { ResourceId } from "./types";

export const QUICK_PROMPTS = ["Mine Iron", "Harvest Silicon", "Patrol Border"] as const;

const RES_WORDS: [RegExp, ResourceId][] = [
  [/\b(iron|fe|ore)\b/, "iron"],
  [/\b(silicon|si|sand)\b/, "silicon"],
  [/\b(aether|crystals?|ae)\b/, "aether"],
];

/** Runs one terminal line: system commands first, then plain-language drone orders. */
export function runCommand(game: Game, raw: string) {
  const text = raw.trim();
  if (!text) return;
  game.log(`> ${text}`, "user");
  const lower = text.toLowerCase();

  if (lower === "sys.boot" || lower === "boot") return game.boot();
  if (lower === "help" || lower === "manual") {
    game.log("Commands: sys.boot · status · scan · cam next · nv · plus plain orders once the AI core is online. Open [manual] for the full list.");
    return game.emit();
  }
  if (!game.booted) {
    game.log("ARK-OS offline. Restore power, then run [sys.boot].", "err");
    return game.emit();
  }
  if (lower === "status") {
    const t = game.telemetry();
    game.log(`Power ${game.stats.used}/${t.power.gen} (demand ${t.power.demand}) · ${t.tflops} TFLOPS · map ${t.explored}% charted.`);
    for (const u of game.drones) {
      const task = u.task.kind === "mine" ? `mining ${RES_META[u.task.res].label}` : u.task.kind;
      game.log(`@${u.name}: ${u.powered ? task : "NO POWER"}`);
    }
    for (const f of game.feeds()) if (f.key.startsWith("cam:")) game.log(`Feed !${f.label} live.`);
    return game.emit();
  }
  if (lower === "scan") {
    const known = game.nodes
      .filter((n) => game.isExplored(n.x, n.y))
      .sort((a, b) => Math.hypot(a.x - 32, a.y - 32) - Math.hypot(b.x - 32, b.y - 32))
      .slice(0, 8);
    if (!known.length) game.log("Scan: no charted nodes.", "warn");
    for (const n of known) game.log(`#${n.id} ${RES_META[n.res].label} ×${n.amount} at ${n.x},${n.y}`);
    return game.emit();
  }
  if (lower === "nv" || lower.includes("night vision")) {
    game.ui.nv = !game.ui.nv;
    game.log(`CCTV night vision ${game.ui.nv ? "on" : "off"}.`);
    return game.emit();
  }
  if (/^cam\b/.test(lower)) {
    const cam = text.match(/![A-Za-z]+-\d+/)?.[0];
    if (cam) return game.followLink(cam);
    return game.cycleFeed(lower.includes("prev") ? -1 : 1);
  }

  if (!game.stats.aiOnline) {
    game.log(
      `Plain-language orders are locked. Needs a powered Drone Bay and 10 TFLOPS (now ${game.stats.tflops}).`,
      "err",
    );
    return game.emit();
  }

  const link = text.match(/[#!][A-Za-z]+-\d+/)?.[0];
  const named = (text.match(/@[A-Za-z][\w-]*/g) ?? [])
    .map((t) => game.drones.find((d) => d.name.toLowerCase() === t.slice(1).toLowerCase()))
    .filter((u): u is Unit => !!u);
  const role = (r: string) => game.drones.filter((u) => game.units.get(u.specId)?.role === r);
  const names = (us: Unit[]) => us.map((u) => `@${u.name}`).join(" ");

  if (/\b(fabricate|build|make|spawn|print)\b/.test(lower)) {
    const spec = [...game.units.values()].find((s) => lower.includes(s.name.toLowerCase()) || lower.includes(s.id));
    if (spec) {
      game.fabricate(spec.id);
      return;
    }
  }
  if (/\b(mine|harvest|gather|collect|dig|extract)\b/.test(lower)) {
    const res = RES_WORDS.find(([re]) => re.test(lower))?.[1] ?? "iron";
    const crew = named.length ? named : role("miner");
    if (!crew.length) game.log("No mining drones available. Fabricate a Scarab.", "warn");
    else {
      game.assign(crew, { kind: "mine", res });
      game.log(`Ack. ${names(crew)} → mining ${RES_META[res].label}.`, "ok");
    }
    return game.emit();
  }
  if (/\b(patrol|scout|recon|explore|border|perimeter)\b/.test(lower)) {
    let crew = named.length ? named : role("scout");
    if (!crew.length) {
      const spare = game.drones.find((u) => u.task.kind === "idle") ?? game.drones[0];
      crew = spare ? [spare] : [];
    }
    if (!crew.length) game.log("No drones available for patrol.", "warn");
    else {
      game.assign(crew, { kind: "patrol" });
      game.log(`Ack. ${names(crew)} → border patrol.`, "ok");
    }
    return game.emit();
  }
  if (/\b(recall|return|home|dock)\b/.test(lower)) {
    const crew = named.length ? named : game.drones;
    game.assign(crew, { kind: "recall" });
    game.log(`Ack. ${crew.length} drone(s) returning to bay.`, "ok");
    return game.emit();
  }
  if (/\b(stop|halt|idle|hold|stand down)\b/.test(lower)) {
    const crew = named.length ? named : game.drones;
    game.assign(crew, { kind: "idle" });
    game.log(`Ack. ${crew.length} drone(s) holding position.`, "ok");
    return game.emit();
  }
  if (link) return game.followLink(link);
  if (named[0]) return game.followLink(`@${named[0].name}`);
  game.log("Directive not understood. Open [manual] for examples.", "err");
  game.emit();
}
