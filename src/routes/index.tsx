import { createFileRoute } from "@tanstack/react-router";

import { DeepgridGame } from "@/components/game/DeepgridGame";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "DEEPGRID — Sci-fi automation & AI robotics" },
      {
        name: "description",
        content:
          "Hand-mine a basalt grid, restore the mainframe, command AI drones in plain language and load AI-written cartridges live.",
      },
      { property: "og:title", content: "DEEPGRID — Sci-fi automation & AI robotics" },
      {
        property: "og:description",
        content: "Screeps meets 2D Minecraft: mine, power up, automate and extend the game with AI cartridges.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return <DeepgridGame />;
}
