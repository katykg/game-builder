import { useSyncExternalStore } from "react";

import type { Game } from "@/engine/game";
import { RES_META } from "@/engine/game";
import type { Cost } from "@/engine/types";
import { RESOURCES } from "@/engine/types";

/** Re-renders the caller whenever the game publishes a change (about five times a second). */
export function useGame(game: Game) {
  useSyncExternalStore(game.subscribe, game.getVersion, game.getVersion);
  return game;
}

export const hudButton =
  "inline-flex items-center gap-1.5 border border-border bg-secondary/70 px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-foreground transition-colors hover:border-primary hover:text-primary focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-40";

export const resText: Record<string, string> = {
  iron: "text-iron",
  silicon: "text-silicon",
  aether: "text-aether",
};

/** Exact cost per resource: green when the stockpile covers it, red when it does not. */
export function CostLine({ game, cost }: { game: Game; cost: Cost }) {
  const parts = RESOURCES.filter((r) => cost[r] > 0);
  if (!parts.length) return <span className="text-muted-foreground">Free</span>;
  return (
    <span className="flex flex-wrap gap-x-2 gap-y-0.5">
      {parts.map((r) => {
        const ok = game.res[r] >= cost[r];
        return (
          <span
            key={r}
            data-affordable={ok}
            className={ok ? "text-power" : "text-destructive"}
            title={`${RES_META[r].label}: have ${game.res[r]}, need ${cost[r]}`}
          >
            {cost[r]} {RES_META[r].label}
          </span>
        );
      })}
    </span>
  );
}
