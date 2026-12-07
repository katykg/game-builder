import { useState } from "react";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Game } from "@/engine/game";

import { hudButton, useGame } from "./shared";

const EXAMPLE = {
  cartridge: "frontier_pack",
  units: [{
    id: "hauler_mk2", name: "Mule", role: "miner", hp: 140, speed: 2, powerDraw: 8, capacity: 9, vision: 3,
    cost: { iron: 9, silicon: 3, aether: 0 }, color: "#ff8a3d", description: "Slow heavy hauler with a deep cargo hold.",
  }],
  buildings: [{
    id: "fusion_tap", name: "Fusion Tap", w: 2, h: 2, hp: 220, powerGen: 60, tflops: 0, vision: 3,
    cost: { iron: 14, silicon: 8, aether: 2 }, color: "#7dff9b", glyph: "✺", description: "Deep-core generator. +60 power.",
  }],
  gear: [{
    id: "recon_visor", name: "Recon Visor", slot: "aux", effect: "vision", value: 2,
    cost: { iron: 2, silicon: 4, aether: 2 }, color: "#f5c542", description: "All sensors see 2 tiles further.",
  }],
  events: [{
    id: "iron_rain", name: "Iron Rain", type: "resource_surge", magnitude: 4, resource: "iron",
    message: "Meteor fragments strike near the base.",
  }],
};

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

/** Strips markdown fences an LLM may wrap around its JSON before parsing. */
function parseCartridge(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("No JSON object found");
  return JSON.parse(text.slice(start, end + 1));
}

export function AgentStudio({ game }: { game: Game }) {
  useGame(game);
  const [text, setText] = useState("");
  const [copied, setCopied] = useState<"idle" | "ok" | "fail">("idle");
  const [result, setResult] = useState<{ ok: boolean; lines: string[] } | null>(null);
  const open = game.ui.modal === "studio";
  const handshake = open ? game.handshake() : "";

  const inject = () => {
    let raw: unknown;
    try {
      raw = parseCartridge(text);
    } catch (e) {
      setResult({ ok: false, lines: [`Not valid JSON: ${e instanceof Error ? e.message : "parse error"}`] });
      return;
    }
    const res = game.injectCartridge(raw);
    if (!res.ok) return setResult({ ok: false, lines: res.errors });
    const c = res.value;
    setResult({
      ok: true,
      lines: [
        ...c.units.map((u) => `Unit “${u.name}” added to Drones`),
        ...c.buildings.map((b) => `Building “${b.name}” added to Fabrication`),
        ...c.gear.map((g) => `Gear “${g.name}” added to the Synth Pod`),
        ...c.events.map((e) => `Event “${e.name}” triggered`),
      ],
    });
    setText("");
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { game.ui.modal = null; game.emit(); } }}>
      <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto font-mono">
        <DialogHeader>
          <DialogTitle className="font-display uppercase tracking-[0.2em] text-primary">🔌 Agent Studio</DialogTitle>
          <DialogDescription>
            Let any AI design new drones, buildings, Synth gear and world events, then load them into the running game.
          </DialogDescription>
        </DialogHeader>

        <section className="space-y-2 border border-border p-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">1 · Brief your AI</h3>
          <p className="text-xs text-muted-foreground">
            Copies a short prompt with live telemetry, the ids already in use and the exact JSON format. Paste it into Grok, Gemini, Claude or any other assistant and ask for a module.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              className={hudButton}
              onClick={async () => {
                setCopied((await copyText(handshake)) ? "ok" : "fail");
              }}
            >
              📋 Copy Agent Handshake
            </button>
            <span role="status" className="text-xs">
              {copied === "ok" && <span className="text-power">Copied to clipboard.</span>}
              {copied === "fail" && <span className="text-destructive">Copy blocked — select the text below instead.</span>}
            </span>
          </div>
          <details className="text-xs">
            <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Preview handshake</summary>
            <pre data-testid="handshake" className="mt-2 max-h-48 select-text overflow-auto whitespace-pre-wrap border border-border bg-background p-2 text-[10px] leading-relaxed text-muted-foreground">
              {handshake}
            </pre>
          </details>
        </section>

        <section className="space-y-2 border border-border p-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">2 · Inject its reply</h3>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-label="Cartridge JSON"
            placeholder='{"cartridge":"my_pack","units":[…],"buildings":[…],"gear":[…],"events":[…]}'
            spellCheck={false}
            className="h-36 w-full resize-y border border-input bg-background p-2 text-[11px] text-foreground outline-hidden placeholder:text-muted-foreground focus:border-primary"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button className={`${hudButton} border-primary text-primary`} disabled={!text.trim()} onClick={inject}>
              ⚡ Inject Cartridge
            </button>
            <label className={`${hudButton} cursor-pointer`}>
              Load .json file
              <input
                type="file"
                accept=".json,application/json,text/plain"
                className="sr-only"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file) setText(await file.text());
                  e.target.value = "";
                }}
              />
            </label>
            <button className={hudButton} onClick={() => setText(JSON.stringify(EXAMPLE, null, 2))}>
              Load example
            </button>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Safe limits: hp 20–500 · speed 1–8 · powerDraw 5–100. Anything outside is rejected, never loaded.
          </p>
          {result && (
            <ul role="status" className={`space-y-0.5 border p-2 text-[11px] ${result.ok ? "border-power text-power" : "border-destructive text-destructive"}`}>
              <li className="font-bold">{result.ok ? "Cartridge injected" : "Cartridge rejected"}</li>
              {result.lines.map((l) => <li key={l}>· {l}</li>)}
            </ul>
          )}
        </section>

        <section className="space-y-2 border border-border p-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">Loaded cartridges</h3>
          {game.cartridges.length === 0 ? (
            <p className="text-xs text-muted-foreground">None yet. Cartridges are saved in this browser and reload with the game.</p>
          ) : (
            <ul className="space-y-1">
              {game.cartridges.map((c) => (
                <li key={c.cartridge} className="flex items-center justify-between gap-2 text-xs">
                  <span className="min-w-0 truncate">
                    <span className="font-bold text-foreground">{c.cartridge}</span>{" "}
                    <span className="text-muted-foreground">
                      {[...c.units, ...c.buildings, ...c.gear].map((s) => s.name).join(", ")}
                    </span>
                  </span>
                  <button className={hudButton} onClick={() => game.removeCartridge(c.cartridge)}>Eject</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </DialogContent>
    </Dialog>
  );
}
