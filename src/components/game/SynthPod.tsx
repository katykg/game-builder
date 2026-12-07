import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Game } from "@/engine/game";
import type { GearEffect, GearSlot, GearSpec } from "@/engine/types";

import { CostLine, hudButton, useGame } from "./shared";

const SLOT_LABEL: Record<GearSlot, string> = { coat: "Outerwear", veil: "Headwear", aux: "Auxiliary" };
const effectText = (g: GearSpec) => {
  const map: Record<GearEffect, string> = {
    tflops: `+${g.value} TFLOPS`,
    mineRate: `Drones mine ${g.value}% faster`,
    droneSpeed: `Drones move ${g.value}% faster`,
    vision: `+${g.value} sensor range`,
    power: `+${g.value} power`,
  };
  return map[g.effect];
};

const CYAN = "var(--aether)";
const GOLD = "var(--gold)";

/** A ball joint: obsidian sphere with a glowing seam ring. */
function Joint({ x, y, r, c }: { x: number; y: number; r: number; c: string }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill="url(#obsidian)" />
      <ellipse cx={x} cy={y} rx={r} ry={r * 0.34} fill="none" stroke={c} strokeWidth={1.6} filter="url(#seam)" />
    </g>
  );
}

function Side({ coat }: { coat: string | null }) {
  return (
    <g strokeLinecap="round">
      {/* arm */}
      <line x1={64} y1={102} x2={57} y2={156} stroke="url(#obsidian)" strokeWidth={13} />
      <line x1={55} y1={172} x2={51} y2={224} stroke="url(#obsidian)" strokeWidth={10.5} />
      {coat && (
        <>
          <line x1={64} y1={100} x2={57} y2={158} stroke={coat} strokeWidth={17} />
          <line x1={55} y1={168} x2={51} y2={218} stroke={coat} strokeWidth={14.5} />
        </>
      )}
      <ellipse cx={49} cy={244} rx={5.5} ry={10} fill="url(#obsidian)" />
      <Joint x={66} y={94} r={9} c={CYAN} />
      <Joint x={56} y={164} r={6.5} c={GOLD} />
      <Joint x={50} y={231} r={5} c={CYAN} />
      {/* leg */}
      <line x1={87} y1={216} x2={85} y2={288} stroke="url(#obsidian)" strokeWidth={17} />
      <line x1={85} y1={308} x2={85} y2={342} stroke="url(#obsidian)" strokeWidth={12.5} />
      <Joint x={87} y={206} r={9.5} c={GOLD} />
      <Joint x={85} y={298} r={8} c={CYAN} />
      {/* heeled recon boot */}
      <path d="M76 338 L94 338 L93 392 L96 408 L88 418 L79 410 L77 392 Z" fill="url(#obsidian)" strokeLinejoin="round" />
      <path d="M78 394 L73 418" stroke="var(--obsidian)" strokeWidth={3} />
      <path d="M79 356 H92 M79 368 H92 M79 380 H92" stroke="oklch(1 0 0 / 14%)" strokeWidth={1.2} />
      <path d="M76 338 H94" stroke={CYAN} strokeWidth={2} filter="url(#seam)" />
    </g>
  );
}

function Mannequin({ game }: { game: Game }) {
  const worn = (slot: GearSlot) => {
    const id = game.equipped[slot];
    return id ? game.gear.get(id) : undefined;
  };
  const coat = worn("coat");
  const veil = worn("veil");
  const aux = worn("aux");
  return (
    <svg viewBox="0 0 200 440" role="img" aria-label="Articulated Synth mannequin" className="h-full max-h-[26rem] w-auto">
      <defs>
        <linearGradient id="obsidian" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="oklch(0.11 0.01 270)" />
          <stop offset="0.45" stopColor="oklch(0.26 0.012 270)" />
          <stop offset="1" stopColor="oklch(0.13 0.01 270)" />
        </linearGradient>
        <filter id="seam" x="-50%" y="-200%" width="200%" height="500%">
          <feGaussianBlur stdDeviation="1.4" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        <pattern id="lace" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path d="M0 0H7M0 0V7" stroke={CYAN} strokeWidth={0.9} />
          <circle cx={3.5} cy={3.5} r={0.9} fill={GOLD} />
        </pattern>
      </defs>
      <ellipse cx={100} cy={424} rx={62} ry={9} fill="oklch(0.3 0.05 240 / 28%)" />
      {/* high ponytail */}
      <path d="M103 28 C116 4 146 8 144 42 C143 66 130 86 127 112 C128 84 123 60 116 46 C112 38 108 33 103 28 Z" fill="url(#obsidian)" />
      <Side coat={coat?.color ?? null} />
      <g transform="translate(200 0) scale(-1 1)"><Side coat={coat?.color ?? null} /></g>
      {/* torso */}
      <rect x={94} y={66} width={12} height={16} fill="url(#obsidian)" />
      <path d="M72 90 Q100 80 128 90 L119 168 Q100 175 81 168 Z" fill="url(#obsidian)" />
      <path d="M80 176 Q100 183 120 176 L124 202 Q100 216 76 202 Z" fill="url(#obsidian)" />
      <ellipse cx={100} cy={172} rx={19.5} ry={4.5} fill="none" stroke={GOLD} strokeWidth={1.8} filter="url(#seam)" />
      <ellipse cx={100} cy={83} rx={7.5} ry={2.4} fill="none" stroke={CYAN} strokeWidth={1.6} filter="url(#seam)" />
      <path d="M100 96 V160" stroke="oklch(1 0 0 / 10%)" strokeWidth={1} />
      {/* head */}
      <ellipse cx={100} cy={47} rx={16.5} ry={21} fill="url(#obsidian)" />
      <ellipse cx={109} cy={27} rx={5} ry={3} fill="none" stroke={GOLD} strokeWidth={1.8} filter="url(#seam)" />
      {coat && (
        <g>
          <path d="M70 88 L100 100 L130 88 L138 150 L148 318 L108 322 L100 190 L92 322 L52 318 L62 150 Z" fill={coat.color} stroke="oklch(1 0 0 / 22%)" strokeWidth={1} strokeLinejoin="round" />
          <path d="M70 88 L100 100 L88 132 Z M130 88 L100 100 L112 132 Z" fill="oklch(1 0 0 / 9%)" />
          <path d="M100 100 V320" stroke="oklch(1 0 0 / 18%)" strokeWidth={1} />
          <rect x={63} y={166} width={74} height={9} fill="oklch(0 0 0 / 45%)" />
          <rect x={95} y={164} width={10} height={13} fill="none" stroke={GOLD} strokeWidth={1.8} />
        </g>
      )}
      {aux && (
        <g filter="url(#seam)">
          <path d="M100 112 l9 5 v10 l-9 5 l-9 -5 v-10 Z" fill={aux.color} stroke="oklch(1 0 0 / 60%)" strokeWidth={1} />
        </g>
      )}
      {veil && (
        <g>
          <path d="M76 44 Q100 0 124 44 L134 100 Q100 114 66 100 Z" fill="url(#lace)" opacity={0.85} />
          <path d="M76 44 Q100 0 124 44 L134 100 Q100 114 66 100 Z" fill={veil.color} opacity={0.16} stroke={veil.color} strokeWidth={1.3} />
        </g>
      )}
    </svg>
  );
}

export function SynthPod({ game }: { game: Game }) {
  useGame(game);
  const active = game.gearActive();
  const slots: GearSlot[] = ["coat", "veil", "aux"];
  const all = [...game.gear.values()];
  return (
    <Dialog open={game.ui.modal === "synth"} onOpenChange={(o) => { if (!o) { game.ui.modal = null; game.emit(); } }}>
      <DialogContent className="max-h-[92dvh] max-w-3xl overflow-y-auto font-mono">
        <DialogHeader>
          <DialogTitle className="font-display uppercase tracking-[0.2em] text-primary">◈ Synth Pod</DialogTitle>
          <DialogDescription>
            {active ? "Containment stable. Fitted gear is boosting the colony." : "Pod has no power — fitted gear gives no bonus until it does."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          <div className="pod-backlight relative grid min-h-[22rem] place-items-center overflow-hidden rounded-md border-2 border-pod-light p-3 shadow-[0_0_60px_-8px_var(--pod-ice)]">
            <div className="pointer-events-none absolute inset-y-0 left-3 w-1.5 bg-pod-light shadow-[0_0_18px_4px_var(--pod-light)]" />
            <div className="pointer-events-none absolute inset-y-0 right-3 w-1.5 bg-pod-light shadow-[0_0_18px_4px_var(--pod-light)]" />
            <Mannequin game={game} />
            <span className="absolute bottom-2 left-1/2 -translate-x-1/2 text-[10px] font-bold uppercase tracking-[0.25em] text-pod-ink">
              Unit SYN-01
            </span>
          </div>
          <div className="space-y-3">
            {slots.map((slot) => {
              const items = all.filter((g) => g.slot === slot);
              if (!items.length) return null;
              return (
                <section key={slot}>
                  <h3 className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground">{SLOT_LABEL[slot]} slot</h3>
                  <ul className="mt-1 space-y-1.5">
                    {items.map((g) => {
                      const owned = game.crafted.includes(g.id);
                      const on = game.equipped[slot] === g.id;
                      return (
                        <li key={g.id} className={`border p-2 text-xs ${on ? "border-primary bg-accent" : "border-border"}`}>
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-bold text-foreground">{g.name}</div>
                              <div className="text-muted-foreground">{g.description}</div>
                              <div className="text-power">{effectText(g)}</div>
                            </div>
                            {owned ? (
                              <button className={hudButton} aria-pressed={on} onClick={() => game.toggleEquip(g.id)}>
                                {on ? "Remove" : "Fit"}
                              </button>
                            ) : (
                              <button className={hudButton} onClick={() => game.craft(g.id)}>Craft</button>
                            )}
                          </div>
                          {!owned && <div className="mt-1 font-bold"><CostLine game={game} cost={g.cost} /></div>}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
