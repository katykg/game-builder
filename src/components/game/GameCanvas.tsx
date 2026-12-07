import { useEffect, useRef, useState } from "react";

import type { Game } from "@/engine/game";
import { MAP, RES_META } from "@/engine/game";
import { render } from "@/engine/render";

interface Tip { key: string; x: number; y: number; title: string; lines: string[]; color: string }

const MIN_ZOOM = 12;
const MAX_ZOOM = 72;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The main viewport: runs the game loop, draws the world and handles mouse, wheel and keys. */
export function GameCanvas({ game }: { game: Game }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [tip, setTip] = useState<Tip | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let w = 0;
    let h = 0;
    let raf = 0;
    let last = performance.now();
    let hover: { x: number; y: number } | null = null;
    const keys = new Set<string>();
    const pointers = new Map<number, { x: number; y: number }>();
    let drag: { x: number; y: number; vx: number; vy: number; moved: boolean } | null = null;
    let pinch: { dist: number; zoom: number } | null = null;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    const world = (cx: number, cy: number) => {
      const r = canvas.getBoundingClientRect();
      return {
        px: cx - r.left,
        py: cy - r.top,
        wx: game.view.x + (cx - r.left - w / 2) / game.view.zoom,
        wy: game.view.y + (cy - r.top - h / 2) / game.view.zoom,
      };
    };
    const zoomAt = (px: number, py: number, next: number) => {
      const v = game.view;
      const wx = v.x + (px - w / 2) / v.zoom;
      const wy = v.y + (py - h / 2) / v.zoom;
      v.zoom = clamp(next, MIN_ZOOM, MAX_ZOOM);
      v.x = clamp(wx - (px - w / 2) / v.zoom, 0, MAP);
      v.y = clamp(wy - (py - h / 2) / v.zoom, 0, MAP);
    };

    const describe = (px: number, py: number, wx: number, wy: number): Tip | null => {
      const tx = Math.floor(wx);
      const ty = Math.floor(wy);
      if (tx < 0 || ty < 0 || tx >= MAP || ty >= MAP || !game.isExplored(tx, ty)) return null;
      const base = { x: px, y: py };
      if (game.ui.placing) {
        const s = game.buildings.get(game.ui.placing);
        const why = game.placeBlocker(game.ui.placing, tx, ty);
        return {
          ...base, key: `place:${tx},${ty}:${why}`, title: s?.name ?? "Build",
          lines: [why ?? "[CLICK TO BUILD]", "Esc or right-click cancels"], color: why ? "#ff5a4a" : "#7dff9b",
        };
      }
      const u = game.unitNear(wx, wy);
      if (u) {
        const s = game.units.get(u.specId);
        const task = u.task.kind === "mine" ? `Mining ${RES_META[u.task.res].label}` : u.task.kind.toUpperCase();
        return {
          ...base, key: `u:${u.uid}:${task}:${u.carry}`, title: `@${u.name}`,
          lines: [u.powered ? task : "NO POWER", `Cargo ${u.carry}/${s?.capacity ?? 0}`, "[CLICK TO TRACK]"],
          color: s?.color ?? "#35e5ff",
        };
      }
      const b = game.buildingAt(tx, ty);
      if (b) {
        const s = game.buildings.get(b.specId);
        if (!s) return null;
        const damaged = b.specId === "mainframe" && !game.booted;
        const lines = [
          damaged ? "Damaged — ARK-OS offline" : s.description,
          s.powerGen > 0 ? `Generates ${s.powerGen} power` : s.powerDraw > 0 ? `Draws ${s.powerDraw} power${b.powered ? "" : " — NO POWER"}` : "Self-powered",
        ];
        if (s.tflops > 0) lines.push(`+${s.tflops} TFLOPS`);
        if (b.specId === "synth_pod") lines.push("[CLICK TO OPEN POD]");
        return { ...base, key: `b:${b.uid}:${b.powered}:${damaged}`, title: `${damaged ? "Damaged " : ""}${s.name} · ${b.tag}`, lines, color: s.color };
      }
      const n = game.nodeAt(tx, ty);
      if (n) {
        const lit = game.isLit(tx, ty);
        return {
          ...base, key: `n:${n.id}:${n.amount}:${lit}`, title: `${RES_META[n.res].label} node · #${n.id}`,
          lines: [`${n.amount} units left`, lit ? "[CLICK TO MINE]" : "Out of sensor range"], color: RES_META[n.res].color,
        };
      }
      return null;
    };

    const updateHover = (e: PointerEvent) => {
      const p = world(e.clientX, e.clientY);
      hover = { x: Math.floor(p.wx), y: Math.floor(p.wy) };
      const next = describe(p.px, p.py, p.wx, p.wy);
      canvas.style.cursor = game.ui.placing ? "crosshair" : next ? "pointer" : "grab";
      setTip((prev) => (prev?.key === next?.key && prev?.x === next?.x && prev?.y === next?.y ? prev : next));
    };

    const click = (wx: number, wy: number) => {
      const tx = Math.floor(wx);
      const ty = Math.floor(wy);
      if (game.ui.placing) {
        game.place(game.ui.placing, tx, ty);
        return;
      }
      const u = game.unitNear(wx, wy);
      if (u) return game.followLink(`@${u.name}`);
      const b = game.buildingAt(tx, ty);
      if (b) {
        if (b.specId === "synth_pod") {
          game.ui.modal = "synth";
          game.emit();
        }
        return;
      }
      const n = game.nodeAt(tx, ty);
      if (n && game.isExplored(tx, ty)) game.handMine(n);
    };

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        if (a && b) pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom: game.view.zoom };
        drag = null;
      } else {
        drag = { x: e.clientX, y: e.clientY, vx: game.view.x, vy: game.view.y, moved: false };
      }
    };
    const onMove = (e: PointerEvent) => {
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        if (a && b) {
          const r = canvas.getBoundingClientRect();
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          zoomAt((a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top, pinch.zoom * (d / Math.max(1, pinch.dist)));
        }
        return;
      }
      if (drag) {
        const dx = e.clientX - drag.x;
        const dy = e.clientY - drag.y;
        if (Math.hypot(dx, dy) > 5) drag.moved = true;
        if (drag.moved) {
          game.view.x = clamp(drag.vx - dx / game.view.zoom, 0, MAP);
          game.view.y = clamp(drag.vy - dy / game.view.zoom, 0, MAP);
        }
      }
      updateHover(e);
    };
    const onUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      if (drag && !drag.moved && e.button === 0) {
        const p = world(e.clientX, e.clientY);
        click(p.wx, p.wy);
        updateHover(e);
      }
      drag = null;
    };
    const onLeave = () => {
      hover = null;
      setTip(null);
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
      const r = canvas.getBoundingClientRect();
      zoomAt(e.clientX - r.left, e.clientY - r.top, game.view.zoom * Math.exp(-dy * 0.0015));
    };
    const onContext = (e: MouseEvent) => {
      e.preventDefault();
      if (game.ui.placing) {
        game.ui.placing = null;
        game.emit();
      }
    };
    const typing = (e: KeyboardEvent) => {
      const t = e.target;
      return t instanceof HTMLElement && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (typing(e) || game.ui.modal) return;
      if (e.key === "Escape" && game.ui.placing) {
        game.ui.placing = null;
        game.emit();
      }
      keys.add(e.key.toLowerCase());
    };
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());

    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const pan = (22 / game.view.zoom) * 34 * dt;
      if (keys.has("w") || keys.has("arrowup")) game.view.y -= pan;
      if (keys.has("s") || keys.has("arrowdown")) game.view.y += pan;
      if (keys.has("a") || keys.has("arrowleft")) game.view.x -= pan;
      if (keys.has("d") || keys.has("arrowright")) game.view.x += pan;
      game.view.x = clamp(game.view.x, 0, MAP);
      game.view.y = clamp(game.view.y, 0, MAP);
      game.tick(dt);
      render(ctx, game, game.view, w, h, { nv: false, main: true, hover });
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    canvas.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("contextmenu", onContext);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("contextmenu", onContext);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      game.save();
    };
  }, [game]);

  return (
    <>
      <canvas
        ref={ref}
        data-testid="grid"
        aria-label="DEEPGRID map. Click resource nodes to mine, drag to pan, scroll to zoom."
        className="absolute inset-0 h-full w-full touch-none"
      />
      {tip && (
        <div
          role="tooltip"
          className="panel pointer-events-none absolute z-20 max-w-64 px-2.5 py-2 text-[11px] leading-snug"
          style={{ left: tip.x + 16, top: tip.y + 16, borderColor: tip.color }}
        >
          <div className="font-display text-xs font-semibold uppercase tracking-wide" style={{ color: tip.color }}>
            {tip.title}
          </div>
          {tip.lines.map((l) => (
            <div key={l} className={l.startsWith("[") ? "mt-1 font-bold text-foreground" : "text-muted-foreground"}>
              {l}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
