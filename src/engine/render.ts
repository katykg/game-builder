import type { Building, Game, ResNode, Unit } from "./game";
import { MAP, RES_META } from "./game";
import type { BuildingSpec } from "./types";

export interface View { x: number; y: number; zoom: number }
export interface RenderOpts {
  nv: boolean;
  /** Main viewport draws hover, placement ghost and floating text; CCTV does not. */
  main: boolean;
  hover: { x: number; y: number } | null;
}

const TILE = 16;
let terrain: HTMLCanvasElement | null = null;
const fogCache = new WeakMap<Game, { canvas: HTMLCanvasElement; version: number }>();

const hash = (x: number, y: number) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export function rgba(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function getTerrain() {
  if (terrain) return terrain;
  const c = document.createElement("canvas");
  c.width = c.height = MAP * TILE;
  const g = c.getContext("2d");
  if (g) {
    for (let y = 0; y < MAP; y++) {
      for (let x = 0; x < MAP; x++) {
        const v = hash(x, y);
        const l = 15 + Math.floor(v * 9);
        g.fillStyle = `rgb(${l},${l + 3},${l + 9})`;
        g.fillRect(x * TILE, y * TILE, TILE, TILE);
        // basalt speckle and hairline cracks
        g.fillStyle = "rgba(0,0,0,0.35)";
        for (let i = 0; i < 3; i++) {
          g.fillRect(x * TILE + hash(x + i * 7, y + 3) * TILE, y * TILE + hash(x + 5, y + i * 11) * TILE, 1.5, 1.5);
        }
        if (v > 0.82) {
          g.strokeStyle = "rgba(90,120,160,0.16)";
          g.lineWidth = 0.6;
          g.beginPath();
          g.moveTo(x * TILE + 2, y * TILE + hash(y, x) * TILE);
          g.lineTo(x * TILE + TILE * 0.6, y * TILE + hash(x, y + 9) * TILE);
          g.lineTo(x * TILE + TILE - 1, y * TILE + hash(y + 4, x) * TILE);
          g.stroke();
        }
      }
    }
  }
  terrain = c;
  return c;
}

function getFog(game: Game) {
  let entry = fogCache.get(game);
  if (!entry) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = MAP;
    entry = { canvas, version: -1 };
    fogCache.set(game, entry);
  }
  if (entry.version !== game.lightVersion) {
    const g = entry.canvas.getContext("2d");
    if (g) {
      const img = g.createImageData(MAP, MAP);
      for (let i = 0; i < MAP * MAP; i++) {
        const dark = game.explored[i] === 1 ? (1 - (game.light[i] ?? 0)) * 0.74 : 1;
        img.data[i * 4] = 2;
        img.data[i * 4 + 1] = 4;
        img.data[i * 4 + 2] = 9;
        img.data[i * 4 + 3] = Math.round(dark * 255);
      }
      g.putImageData(img, 0, 0);
    }
    entry.version = game.lightVersion;
  }
  return entry.canvas;
}

function drawNode(ctx: CanvasRenderingContext2D, n: ResNode, cx: number, cy: number, z: number, t: number) {
  const color = RES_META[n.res].color;
  const pulse = 0.72 + 0.28 * Math.sin(t * 2.2 + n.x * 1.3 + n.y * 0.7);
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, z * 1.05);
  glow.addColorStop(0, rgba(color, 0.5 * pulse));
  glow.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(cx - z * 1.05, cy - z * 1.05, z * 2.1, z * 2.1);
  for (let i = 0; i < 3; i++) {
    const dx = (hash(n.x + i, n.y) - 0.5) * z * 0.5;
    const dy = (hash(n.x, n.y + i) - 0.5) * z * 0.3 + z * 0.1;
    const hgt = z * (0.22 + hash(n.x + i * 3, n.y + i) * 0.2);
    const wd = hgt * 0.42;
    ctx.beginPath();
    ctx.moveTo(cx + dx, cy + dy - hgt);
    ctx.lineTo(cx + dx + wd, cy + dy - hgt * 0.2);
    ctx.lineTo(cx + dx, cy + dy + hgt * 0.35);
    ctx.lineTo(cx + dx - wd, cy + dy - hgt * 0.2);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + dx, cy + dy - hgt);
    ctx.lineTo(cx + dx, cy + dy + hgt * 0.35);
    ctx.lineTo(cx + dx - wd, cy + dy - hgt * 0.2);
    ctx.closePath();
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    ctx.fill();
  }
}

function drawBuilding(
  ctx: CanvasRenderingContext2D, game: Game, b: Building, s: BuildingSpec, px: number, py: number,
  z: number, t: number,
) {
  const pw = s.w * z;
  const ph = s.h * z;
  const pad = z * 0.08;
  const cx = px + pw / 2;
  const cy = py + ph / 2;
  const damaged = b.specId === "mainframe" && !game.booted;
  let color = damaged ? "#ff5a4a" : s.color;
  if (!b.powered) color = "#6b7686";
  const flicker = damaged ? 0.55 + 0.45 * Math.sin(t * 7) * Math.sin(t * 2.3) : 1;

  if (b.specId === "synth_pod" && b.powered) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const r = z * (2.3 + 0.15 * Math.sin(t * 1.6));
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, "rgba(223,246,255,0.55)");
    g.addColorStop(0.4, "rgba(150,215,255,0.2)");
    g.addColorStop(1, "rgba(150,215,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.restore();
  }
  if (s.camera && b.powered) {
    const a = t * 0.8 + b.uid;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, z * 3.2, a - 0.45, a + 0.45);
    ctx.closePath();
    ctx.fillStyle = rgba(s.color, 0.1);
    ctx.fill();
  }

  ctx.beginPath();
  ctx.roundRect(px + pad, py + pad, pw - pad * 2, ph - pad * 2, z * 0.14);
  const body = ctx.createLinearGradient(px, py, px, py + ph);
  body.addColorStop(0, "#131b28");
  body.addColorStop(1, "#090d14");
  ctx.fillStyle = body;
  ctx.fill();
  ctx.lineWidth = Math.max(4, z * 0.16);
  ctx.strokeStyle = rgba(color, 0.14 * flicker);
  ctx.stroke();
  ctx.lineWidth = Math.max(1.5, z * 0.05);
  ctx.strokeStyle = rgba(color, 0.9 * flicker);
  ctx.stroke();

  if (b.specId === "power_cell") {
    for (let i = 0; i < 4; i++) {
      const bw = (pw - pad * 6) / 4;
      const level = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.5 + i * 0.6));
      ctx.fillStyle = rgba(color, 0.18);
      ctx.fillRect(px + pad * 2.4 + i * (bw + pad * 0.4), py + ph * 0.25, bw, ph * 0.5);
      ctx.fillStyle = rgba(color, 0.85);
      ctx.fillRect(px + pad * 2.4 + i * (bw + pad * 0.4), py + ph * 0.75 - ph * 0.5 * level, bw, ph * 0.5 * level);
    }
  } else if (b.specId === "synth_pod") {
    ctx.beginPath();
    ctx.roundRect(cx - pw * 0.2, py + ph * 0.16, pw * 0.4, ph * 0.68, pw * 0.2);
    const pod = ctx.createLinearGradient(cx, py, cx, py + ph);
    pod.addColorStop(0, b.powered ? "#ffffff" : "#56606c");
    pod.addColorStop(1, b.powered ? "#9fdcff" : "#343b45");
    ctx.fillStyle = pod;
    ctx.fill();
    ctx.fillStyle = "#0a0c10";
    ctx.beginPath();
    ctx.arc(cx, py + ph * 0.34, pw * 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(cx - pw * 0.045, py + ph * 0.41, pw * 0.09, ph * 0.33);
  } else {
    ctx.fillStyle = rgba(color, flicker);
    ctx.font = `${Math.min(pw, ph) * 0.44}px ui-monospace, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(s.glyph, cx, cy);
    if (b.specId === "mainframe" && game.booted) {
      ctx.beginPath();
      ctx.arc(cx, cy, z * (0.62 + 0.08 * Math.sin(t * 2)), 0, Math.PI * 2);
      ctx.strokeStyle = rgba(color, 0.5);
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  if (z >= 26) {
    ctx.font = "600 9px ui-monospace, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    const label = damaged ? "DAMAGED" : b.powered ? b.tag : "NO POWER";
    ctx.fillStyle = damaged || !b.powered ? "#ff7a6b" : "rgba(200,225,245,0.75)";
    ctx.fillText(label, cx, py + ph + 2);
  }
}

function drawUnit(ctx: CanvasRenderingContext2D, game: Game, u: Unit, cx: number, cy: number, z: number, t: number) {
  const spec = game.units.get(u.specId);
  if (!spec) return;
  const color = u.powered ? spec.color : "#6b7686";
  const y = cy + Math.sin(t * 4 + u.uid) * z * 0.05;
  const glow = ctx.createRadialGradient(cx, y, 0, cx, y, z * 0.7);
  glow.addColorStop(0, rgba(color, 0.45));
  glow.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(cx - z * 0.7, y - z * 0.7, z * 1.4, z * 1.4);
  const r = z * 0.24;
  ctx.beginPath();
  if (spec.role === "scout") {
    ctx.moveTo(cx, y - r);
    ctx.lineTo(cx + r * 0.9, y + r * 0.75);
    ctx.lineTo(cx - r * 0.9, y + r * 0.75);
  } else {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + t * 0.6;
      ctx.lineTo(cx + Math.cos(a) * r, y + Math.sin(a) * r);
    }
  }
  ctx.closePath();
  ctx.fillStyle = "#0b1017";
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.5, z * 0.06);
  ctx.stroke();
  ctx.fillStyle = u.carry > 0 ? RES_META[u.carryRes].color : color;
  ctx.beginPath();
  ctx.arc(cx, y, r * 0.32, 0, Math.PI * 2);
  ctx.fill();
  if (z >= 26) {
    ctx.font = "600 9px ui-monospace, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillStyle = "rgba(200,225,245,0.8)";
    ctx.fillText(u.name, cx, y + r + 3);
  }
}

export function render(
  ctx: CanvasRenderingContext2D, game: Game, view: View, w: number, h: number, opts: RenderOpts,
) {
  const z = view.zoom;
  const ox = w / 2 - view.x * z;
  const oy = h / 2 - view.y * z;
  const t = game.time;
  const size = MAP * z;

  ctx.fillStyle = "#020409";
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(getTerrain(), ox, oy, size, size);

  if (z >= 18) {
    const x0 = Math.max(0, Math.floor(-ox / z));
    const x1 = Math.min(MAP, Math.ceil((w - ox) / z));
    const y0 = Math.max(0, Math.floor(-oy / z));
    const y1 = Math.min(MAP, Math.ceil((h - oy) / z));
    ctx.strokeStyle = "rgba(130,190,235,0.06)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = x0; x <= x1; x++) {
      ctx.moveTo(Math.round(ox + x * z) + 0.5, oy + y0 * z);
      ctx.lineTo(Math.round(ox + x * z) + 0.5, oy + y1 * z);
    }
    for (let y = y0; y <= y1; y++) {
      ctx.moveTo(ox + x0 * z, Math.round(oy + y * z) + 0.5);
      ctx.lineTo(ox + x1 * z, Math.round(oy + y * z) + 0.5);
    }
    ctx.stroke();
  }

  const onScreen = (sx: number, sy: number, m: number) => sx > -m && sy > -m && sx < w + m && sy < h + m;

  for (const n of game.nodes) {
    if (game.explored[n.y * MAP + n.x] !== 1) continue;
    const sx = ox + (n.x + 0.5) * z;
    const sy = oy + (n.y + 0.5) * z;
    if (onScreen(sx, sy, z * 2)) drawNode(ctx, n, sx, sy, z, t);
  }

  // power and data lines
  const centre = (b: Building, s: BuildingSpec) => ({ x: ox + (b.x + s.w / 2) * z, y: oy + (b.y + s.h / 2) * z });
  const gens: { x: number; y: number }[] = [];
  let core: { x: number; y: number } | null = null;
  for (const b of game.placed) {
    const s = game.buildings.get(b.specId);
    if (!s) continue;
    if (s.powerGen > 0) gens.push(centre(b, s));
    if (b.specId === "mainframe") core = centre(b, s);
  }
  ctx.lineCap = "round";
  for (const b of game.placed) {
    const s = game.buildings.get(b.specId);
    if (!s) continue;
    const c = centre(b, s);
    const needsPower = s.powerDraw > 0 || b.specId === "mainframe";
    if (needsPower && gens.length) {
      let best = gens[0];
      let bd = Infinity;
      for (const g of gens) {
        const d = Math.hypot(g.x - c.x, g.y - c.y);
        if (d < bd) {
          bd = d;
          best = g;
        }
      }
      if (best) {
        const col = b.powered ? "#7dff9b" : "#ff5a4a";
        ctx.beginPath();
        ctx.moveTo(best.x, best.y);
        ctx.lineTo(c.x, c.y);
        ctx.setLineDash([]);
        ctx.lineWidth = Math.max(4, z * 0.16);
        ctx.strokeStyle = rgba(col, 0.1);
        ctx.stroke();
        ctx.setLineDash([z * 0.2, z * 0.2]);
        ctx.lineDashOffset = b.powered ? -t * z * 0.7 : 0;
        ctx.lineWidth = Math.max(1.5, z * 0.055);
        ctx.strokeStyle = rgba(col, 0.7);
        ctx.stroke();
      }
    }
    if (core && b.powered && game.booted && (s.tflops > 0 || s.camera)) {
      ctx.beginPath();
      ctx.moveTo(c.x + 3, c.y + 3);
      ctx.lineTo(core.x + 3, core.y + 3);
      ctx.setLineDash([z * 0.05, z * 0.24]);
      ctx.lineDashOffset = -t * z * 1.4;
      ctx.lineWidth = Math.max(2, z * 0.07);
      ctx.strokeStyle = "rgba(53,229,255,0.85)";
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);

  for (const b of game.placed) {
    const s = game.buildings.get(b.specId);
    if (!s) continue;
    const px = ox + b.x * z;
    const py = oy + b.y * z;
    if (onScreen(px + (s.w * z) / 2, py + (s.h * z) / 2, z * 4)) drawBuilding(ctx, game, b, s, px, py, z, t);
  }
  for (const u of game.drones) {
    const sx = ox + u.x * z;
    const sy = oy + u.y * z;
    if (onScreen(sx, sy, z)) drawUnit(ctx, game, u, sx, sy, z, t);
  }

  ctx.globalAlpha = opts.nv ? 0.4 : 1;
  ctx.drawImage(getFog(game), ox, oy, size, size);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = "rgba(53,229,255,0.25)";
  ctx.lineWidth = 2;
  ctx.strokeRect(ox, oy, size, size);

  if (!opts.main) return;

  const flash = game.ui.flash;
  if (flash && flash.until > t) {
    const k = 1 - (flash.until - t) / 1.6;
    ctx.beginPath();
    ctx.arc(ox + flash.x * z, oy + flash.y * z, z * (0.6 + k * 1.6), 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255,255,255,${1 - k})`;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  const hover = opts.hover;
  if (hover && hover.x >= 0 && hover.y >= 0 && hover.x < MAP && hover.y < MAP) {
    const spec = game.ui.placing ? game.buildings.get(game.ui.placing) : undefined;
    if (spec) {
      const ok = game.placeBlocker(spec.id, hover.x, hover.y) === null;
      const col = ok ? "#7dff9b" : "#ff5a4a";
      ctx.fillStyle = rgba(col, 0.22);
      ctx.fillRect(ox + hover.x * z, oy + hover.y * z, spec.w * z, spec.h * z);
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.strokeRect(ox + hover.x * z + 1, oy + hover.y * z + 1, spec.w * z - 2, spec.h * z - 2);
    } else {
      ctx.strokeStyle = "rgba(53,229,255,0.6)";
      ctx.lineWidth = 1;
      ctx.strokeRect(ox + hover.x * z + 0.5, oy + hover.y * z + 0.5, z - 1, z - 1);
    }
  }

  ctx.font = "700 13px ui-monospace, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const f of game.floaters) {
    const age = t - f.born;
    ctx.fillStyle = rgba(f.color, Math.max(0, 1 - age));
    ctx.fillText(f.text, ox + f.x * z, oy + f.y * z - age * z * 0.9);
  }
}
