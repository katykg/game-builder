import { useEffect, useRef, useState } from "react";

import { QUICK_PROMPTS, runCommand } from "@/engine/commands";
import type { Game, LogKind } from "@/engine/game";

import { useGame } from "./shared";

const TOKEN = /(@[A-Za-z][\w-]*|#[A-Z]{2}-\d+|![A-Z]+-\d+|\[sys\.boot\]|\[manual\])/g;
const kindClass: Record<LogKind, string> = {
  sys: "text-muted-foreground",
  ok: "text-power",
  warn: "text-iron",
  err: "text-destructive",
  user: "text-foreground",
};
const tokenClass = (t: string) =>
  t.startsWith("@") ? "text-iron" : t.startsWith("#") ? "text-silicon" : t.startsWith("!") ? "text-destructive" : "text-primary";

/** Renders a log line with its @Bot, #Node, !CAM and [command] parts as clickable links. */
function LogLine({ game, text }: { game: Game; text: string }) {
  return (
    <>
      {text.split(TOKEN).map((part, i) => {
        if (i % 2 === 0) return part;
        const act = () => {
          if (part === "[sys.boot]") runCommand(game, "sys.boot");
          else if (part === "[manual]") {
            game.ui.modal = "manual";
            game.emit();
          } else game.followLink(part);
        };
        return (
          <button key={i} onClick={act} className={`font-bold underline underline-offset-2 hover:text-foreground ${tokenClass(part)}`}>
            {part}
          </button>
        );
      })}
    </>
  );
}

export function Terminal({ game }: { game: Game }) {
  useGame(game);
  const [value, setValue] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const count = game.logs.length;
  const lastId = game.logs[count - 1]?.id;
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [lastId]);
  const ai = game.stats.aiOnline;

  return (
    <section aria-label="Mainframe terminal" className="panel flex h-72 w-[min(27rem,calc(100vw-1.5rem))] flex-col">
      <h2 className="flex items-center justify-between border-b border-border px-3 py-1.5 font-display text-xs font-semibold uppercase tracking-[0.2em] text-primary">
        Mainframe terminal
        <span className={`font-mono text-[10px] tracking-normal ${ai ? "text-power" : "text-muted-foreground"}`}>
          {ai ? "AI CORE ONLINE" : game.booted ? "AI CORE LOCKED" : "NO KERNEL"}
        </span>
      </h2>
      <div role="log" className="min-h-0 flex-1 select-text space-y-0.5 overflow-y-auto px-3 py-2 text-[11px] leading-relaxed">
        {game.logs.map((l) => (
          <p key={l.id} className={kindClass[l.kind]}>
            <LogLine game={game} text={l.text} />
          </p>
        ))}
        <div ref={end} />
      </div>
      <div className="flex flex-wrap gap-1.5 border-t border-border px-3 py-1.5">
        {QUICK_PROMPTS.map((p) => (
          <button
            key={p}
            disabled={!ai}
            title={ai ? `Send “${p}”` : "Unlocks with a Drone Bay and a Data Center Rack"}
            onClick={() => runCommand(game, p)}
            className="border border-border bg-secondary/60 px-2 py-0.5 text-[11px] font-bold text-primary transition-colors hover:border-primary disabled:text-muted-foreground disabled:opacity-60"
          >
            [{p}]
          </button>
        ))}
      </div>
      <form
        className="flex items-center gap-2 border-t border-border px-3 py-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          runCommand(game, value);
          setValue("");
        }}
      >
        <span className="text-primary">&gt;</span>
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-label="Terminal command"
          placeholder={ai ? "e.g. mine silicon, patrol border" : game.booted ? "status, scan, help" : "sys.boot"}
          className="min-w-0 flex-1 bg-transparent text-xs text-foreground outline-hidden placeholder:text-muted-foreground"
          autoComplete="off"
          spellCheck={false}
        />
      </form>
    </section>
  );
}
