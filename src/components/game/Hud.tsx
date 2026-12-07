import { Check, Lock } from "lucide-react";

import type { Game } from "@/engine/game";
import { RES_META } from "@/engine/game";
import { runCommand } from "@/engine/commands";
import { RESOURCES } from "@/engine/types";

import { CostLine, hudButton, resText, useGame } from "./shared";

export function TopHud({ game, onReset }: { game: Game; onReset: () => void }) {
  useGame(game);
  const { stats } = game;
  return (
    <header className="panel absolute inset-x-0 top-0 z-30 flex flex-wrap items-center gap-x-4 gap-y-2 border-x-0 border-t-0 px-3 py-2">
      <h1 className="font-display text-lg font-bold tracking-[0.3em] text-primary">DEEPGRID</h1>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs" aria-label="Stockpile">
        {RESOURCES.map((r) => (
          <span key={r} className="flex items-center gap-1.5" title={RES_META[r].label}>
            <span className={`h-2 w-2 rotate-45 bg-current ${resText[r] ?? ""}`} />
            <span className="text-muted-foreground">{RES_META[r].label}</span>
            <span data-testid={`res-${r}`} className={`font-bold tabular-nums ${resText[r] ?? ""}`}>{game.res[r]}</span>
          </span>
        ))}
        <span className="flex items-center gap-1.5" title="Power used / generated">
          <span className="text-muted-foreground">Power</span>
          <span data-testid="power" className={`font-bold tabular-nums ${stats.brownout ? "text-destructive" : "text-power"}`}>
            {stats.demand}/{stats.gen}
          </span>
        </span>
        <span className="flex items-center gap-1.5" title="Compute available to ARK-OS">
          <span className="text-muted-foreground">TFLOPS</span>
          <span data-testid="tflops" className="font-bold tabular-nums text-silicon">{stats.tflops}</span>
        </span>
        <span className={`font-bold ${game.booted ? "text-power" : "text-destructive"}`}>
          ARK-OS {game.booted ? (stats.aiOnline ? "· AI ONLINE" : "ONLINE") : "OFFLINE"}
        </span>
      </div>
      <div className="ml-auto flex flex-wrap items-center gap-2">
        <button className={hudButton} onClick={() => { game.ui.modal = "studio"; game.emit(); }}>
          🔌 Agent Studio / Load Cartridge
        </button>
        <button className={hudButton} onClick={() => { game.ui.modal = "manual"; game.emit(); }}>
          📖 Field Manual
        </button>
        <button
          className={hudButton}
          onClick={() => {
            if (window.confirm("Abandon this colony and start a new one? Loaded cartridges stay.")) onReset();
          }}
        >
          New colony
        </button>
      </div>
    </header>
  );
}

export function Checklist({ game }: { game: Game }) {
  useGame(game);
  const steps = game.steps();
  const current = steps.findIndex((s) => !s.done);
  return (
    <section aria-label="Bootstrap checklist" className="panel w-72 p-3">
      <h2 className="font-display text-xs font-semibold uppercase tracking-[0.2em] text-primary">
        Bootstrap sequence
      </h2>
      <ol className="mt-2 space-y-2">
        {steps.map((s, i) => (
          <li key={s.label} data-done={s.done} className={`flex gap-2 text-xs ${i === current ? "" : "opacity-60"}`}>
            <span
              className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center border text-[10px] font-bold ${
                s.done ? "border-power bg-power text-primary-foreground" : i === current ? "border-primary text-primary" : "border-border text-muted-foreground"
              }`}
            >
              {s.done ? <Check className="h-3 w-3" /> : i + 1}
            </span>
            <span className="min-w-0">
              <span className={`block font-bold ${s.done ? "text-power line-through decoration-power/50" : "text-foreground"}`}>
                {s.label}
              </span>
              {i === 2 && !s.done && current === 2 ? (
                <button
                  className="font-bold text-primary underline underline-offset-2 hover:text-foreground"
                  onClick={() => runCommand(game, "sys.boot")}
                >
                  [sys.boot]
                </button>
              ) : (
                <span className="block text-muted-foreground">{s.detail}</span>
              )}
            </span>
          </li>
        ))}
      </ol>
      {current === -1 && (
        <p className="mt-2 border-t border-border pt-2 text-xs text-power">
          Colony bootstrapped. Give plain-language orders in the terminal.
        </p>
      )}
    </section>
  );
}

export function BuildMenu({ game }: { game: Game }) {
  useGame(game);
  const structures = [...game.buildings.values()].filter((s) => s.id !== "mainframe");
  const drones = [...game.units.values()];
  const bay = game.hasPowered("drone_bay");
  return (
    <section aria-label="Build menu" className="panel flex max-h-[calc(100dvh-22rem)] w-64 flex-col">
      <h2 className="border-b border-border px-3 py-2 font-display text-xs font-semibold uppercase tracking-[0.2em] text-primary">
        Fabrication
      </h2>
      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2">
        {structures.map((s) => {
          const locked = s.id !== "power_cell" && !game.booted;
          const active = game.ui.placing === s.id;
          return (
            <button
              key={s.id}
              disabled={locked}
              aria-pressed={active}
              onClick={() => { game.ui.placing = active ? null : s.id; game.emit(); }}
              className={`block w-full border px-2 py-1.5 text-left text-[11px] transition-colors disabled:opacity-45 ${
                active ? "border-primary bg-accent" : "border-border bg-secondary/50 hover:border-primary"
              }`}
            >
              <span className="flex items-center gap-2">
                <span className="grid h-6 w-6 shrink-0 place-items-center border text-sm" style={{ borderColor: s.color, color: s.color }}>
                  {s.glyph}
                </span>
                <span className="min-w-0 flex-1 truncate font-bold text-foreground">{s.name}</span>
                {locked ? <Lock className="h-3 w-3 shrink-0 text-muted-foreground" /> : (
                  <span className="shrink-0 text-muted-foreground">{s.w}×{s.h}</span>
                )}
              </span>
              <span className="mt-1 block text-muted-foreground">
                {s.powerGen > 0 ? `+${s.powerGen} power` : `−${s.powerDraw} power`}
                {s.tflops > 0 ? ` · +${s.tflops} TFLOPS` : ""}
                {s.source === "cartridge" ? " · cartridge" : ""}
              </span>
              <span className="mt-0.5 block font-bold">
                {locked ? <span className="text-muted-foreground">Boot ARK-OS to unlock</span> : <CostLine game={game} cost={s.cost} />}
              </span>
            </button>
          );
        })}
        <h3 className="px-1 pt-2 font-display text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
          Drones {bay ? "" : "· needs a powered Drone Bay"}
        </h3>
        {drones.map((s) => (
          <button
            key={s.id}
            disabled={!bay}
            onClick={() => game.fabricate(s.id)}
            className="block w-full border border-border bg-secondary/50 px-2 py-1.5 text-left text-[11px] transition-colors hover:border-primary disabled:opacity-45"
          >
            <span className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 shrink-0 rotate-45" style={{ background: s.color }} />
              <span className="min-w-0 flex-1 truncate font-bold text-foreground">{s.name}</span>
              <span className="shrink-0 text-muted-foreground">{s.role}</span>
            </span>
            <span className="mt-1 block text-muted-foreground">
              −{s.powerDraw} power · speed {s.speed} · cargo {s.capacity}
              {s.source === "cartridge" ? " · cartridge" : ""}
            </span>
            <span className="mt-0.5 block font-bold"><CostLine game={game} cost={s.cost} /></span>
          </button>
        ))}
      </div>
      {game.ui.placing && (
        <p className="border-t border-border px-3 py-1.5 text-[11px] text-primary">Click the map to place · Esc cancels</p>
      )}
    </section>
  );
}
