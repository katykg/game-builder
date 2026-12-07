import { useEffect, useState } from "react";

import { installAgentHook } from "@/engine/agentHook";
import { Game } from "@/engine/game";

import { AgentStudio } from "./AgentStudio";
import { Cctv } from "./Cctv";
import { FieldManual } from "./FieldManual";
import { GameCanvas } from "./GameCanvas";
import { BuildMenu, Checklist, TopHud } from "./Hud";
import { SynthPod } from "./SynthPod";
import { Terminal } from "./Terminal";

/** Creates the game in the browser only (it needs canvas, storage and random numbers). */
export function DeepgridGame() {
  const [game, setGame] = useState<Game | null>(null);
  const [epoch, setEpoch] = useState(0);

  useEffect(() => {
    const g = new Game();
    setGame(g);
    return installAgentHook(g);
  }, [epoch]);

  if (!game) {
    return (
      <div className="grid h-dvh place-items-center bg-background font-mono text-sm text-muted-foreground">
        Initialising grid…
      </div>
    );
  }

  return (
    <main className="relative h-dvh w-full select-none overflow-hidden bg-background font-mono text-foreground">
      <GameCanvas game={game} />
      <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_160px_40px_oklch(0_0_0/60%)]" />
      <TopHud
        game={game}
        onReset={() => {
          Game.clearSave();
          setGame(null);
          setEpoch((e) => e + 1);
        }}
      />
      <div className="absolute left-3 top-24 z-20 lg:top-14"><Checklist game={game} /></div>
      <div className="absolute right-3 top-24 z-20 hidden sm:block lg:top-14"><BuildMenu game={game} /></div>
      <div className="absolute bottom-3 left-3 z-20"><Terminal game={game} /></div>
      <div className="absolute bottom-3 right-3 z-20 hidden md:block"><Cctv game={game} /></div>
      <AgentStudio game={game} />
      <FieldManual game={game} />
      <SynthPod game={game} />
    </main>
  );
}
