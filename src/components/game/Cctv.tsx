import { useEffect, useRef } from "react";

import type { Game } from "@/engine/game";
import { render } from "@/engine/render";

import { useGame } from "./shared";

const W = 300;
const H = 180;

/** Picture-in-picture CRT monitor showing camera pylons, drones or the border sweep. */
export function Cctv({ game }: { game: Game }) {
  useGame(game);
  const ref = useRef<HTMLCanvasElement>(null);
  const feed = game.currentFeed();
  const live = !!feed;

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let raf = 0;
    const frame = () => {
      const f = game.currentFeed();
      if (f) {
        render(ctx, game, { x: f.x, y: f.y, zoom: 20 }, W, H, { nv: game.ui.nv, main: false, hover: null });
      } else {
        // no kernel, no signal: static noise
        const img = ctx.createImageData(W, H);
        for (let i = 0; i < img.data.length; i += 4) {
          const v = Math.random() * 70;
          img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
          img.data[i + 3] = 255;
        }
        ctx.putImageData(img, 0, 0);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [game]);

  const clock = new Date(game.time * 1000).toISOString().slice(11, 19);
  return (
    <section aria-label="CCTV monitor" className="panel w-[19.5rem] p-1.5">
      <div className="flex items-center justify-between px-1 pb-1 font-display text-[10px] font-semibold uppercase tracking-[0.2em] text-primary">
        Live CCTV
        <span className="flex items-center gap-1">
          <button aria-label="Previous feed" disabled={!live} onClick={() => game.cycleFeed(-1)} className="border border-border px-1.5 text-foreground hover:border-primary disabled:opacity-40">‹</button>
          <button aria-label="Next feed" disabled={!live} onClick={() => game.cycleFeed(1)} className="border border-border px-1.5 text-foreground hover:border-primary disabled:opacity-40">›</button>
          <button
            aria-pressed={game.ui.nv}
            disabled={!live}
            onClick={() => { game.ui.nv = !game.ui.nv; game.emit(); }}
            className={`border px-1.5 font-mono tracking-normal disabled:opacity-40 ${game.ui.nv ? "border-power text-power" : "border-border text-foreground hover:border-primary"}`}
          >
            Night vision
          </button>
        </span>
      </div>
      <div className="crt-flicker relative overflow-hidden rounded-md border border-border bg-background">
        <canvas
          ref={ref}
          width={W}
          height={H}
          className="block w-full"
          style={game.ui.nv && live ? { filter: "grayscale(1) brightness(1.7) contrast(1.15) sepia(1) hue-rotate(65deg) saturate(3.2)" } : undefined}
        />
        <div className="scanlines pointer-events-none absolute inset-0" />
        <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_40px_10px_oklch(0_0_0/75%)]" />
        <div className="pointer-events-none absolute inset-x-2 top-1.5 flex justify-between text-[10px] font-bold text-foreground">
          <span data-testid="cctv-feed">{live ? `${feed.key.startsWith("cam:") ? "!" : feed.key.startsWith("unit:") ? "@" : ""}${feed.label}` : "NO SIGNAL"}</span>
          {live && <span className="text-destructive">● REC</span>}
        </div>
        <div className="pointer-events-none absolute inset-x-2 bottom-1.5 flex justify-between text-[10px] text-foreground/80">
          <span>{live ? `${feed.x.toFixed(0)},${feed.y.toFixed(0)}` : "boot ARK-OS for feeds"}</span>
          <span>{clock}</span>
        </div>
      </div>
    </section>
  );
}
