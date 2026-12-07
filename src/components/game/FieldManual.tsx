import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { runCommand } from "@/engine/commands";
import type { Game } from "@/engine/game";

import { useGame } from "./shared";

const SECTIONS: { title: string; note: string; commands: [string, string][] }[] = [
  {
    title: "System",
    note: "Work as soon as the mainframe has power.",
    commands: [
      ["sys.boot", "Start ARK-OS once a Power Cell is built."],
      ["status", "Power, compute and what every drone is doing."],
      ["scan", "List the nearest charted resource nodes."],
    ],
  },
  {
    title: "Drone orders",
    note: "Plain language. Needs a powered Drone Bay and 10 TFLOPS.",
    commands: [
      ["mine iron", "Send every mining drone to Iron."],
      ["harvest silicon", "Send every mining drone to Silicon."],
      ["mine aether", "Collect Aether Crystal for the Synth Pod."],
      ["patrol border", "Scouts circle the base and chart new ground."],
      ["recall", "Bring all drones home and unload."],
      ["halt", "Drones hold position."],
      ["fabricate scarab", "Build another mining drone at the bay."],
    ],
  },
  {
    title: "Cameras",
    note: "Build Camera Pylons to add feeds.",
    commands: [
      ["cam next", "Switch the CCTV monitor to the next feed."],
      ["nv", "Toggle night vision on the monitor."],
    ],
  },
];

export function FieldManual({ game }: { game: Game }) {
  useGame(game);
  const run = (cmd: string) => {
    game.ui.modal = null;
    runCommand(game, cmd);
  };
  return (
    <Dialog open={game.ui.modal === "manual"} onOpenChange={(o) => { if (!o) { game.ui.modal = null; game.emit(); } }}>
      <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto font-mono">
        <DialogHeader>
          <DialogTitle className="font-display uppercase tracking-[0.2em] text-primary">📖 Field Manual</DialogTitle>
          <DialogDescription>Click any command to send it to the mainframe terminal.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 text-xs sm:grid-cols-2">
          <section className="border border-border p-3 sm:col-span-2">
            <h3 className="font-bold uppercase tracking-wider text-foreground">Controls</h3>
            <ul className="mt-1 space-y-0.5 text-muted-foreground">
              <li>Click a glowing node to mine it by hand. Amber is Iron, violet is Silicon, cyan is Aether Crystal.</li>
              <li>Drag or use W A S D to move the view. Scroll to zoom.</li>
              <li>Pick a blueprint, then click the map to place it. New structures must sit within 7 tiles of the grid.</li>
              <li>
                In the log, click <span className="text-iron">@Bot</span> to follow a drone, <span className="text-silicon">#Node</span> to jump to a deposit and <span className="text-destructive">!CAM</span> to switch the monitor.
              </li>
            </ul>
          </section>
          {SECTIONS.map((s) => (
            <section key={s.title} className="border border-border p-3">
              <h3 className="font-bold uppercase tracking-wider text-foreground">{s.title}</h3>
              <p className="text-muted-foreground">{s.note}</p>
              <ul className="mt-2 space-y-1.5">
                {s.commands.map(([cmd, what]) => (
                  <li key={cmd}>
                    <button onClick={() => run(cmd)} className="font-bold text-primary underline underline-offset-2 hover:text-foreground">
                      {cmd}
                    </button>
                    <span className="block text-muted-foreground">{what}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <section className="border border-border p-3">
            <h3 className="font-bold uppercase tracking-wider text-foreground">Targeting</h3>
            <p className="mt-1 text-muted-foreground">
              Name a drone to order just that one, for example “@Scarab-1 mine silicon”. Without a name, the order goes to every drone that fits the job.
            </p>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
