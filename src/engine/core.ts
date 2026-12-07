import type { BuildingSpec, GearSpec, UnitSpec } from "./types";

// Built-in content. Cartridges add to these at runtime through the registry in game.ts.
export const CORE_BUILDINGS: BuildingSpec[] = [
  {
    id: "mainframe", name: "Mainframe", w: 2, h: 2, hp: 500, powerDraw: 0, powerGen: 0, tflops: 0,
    vision: 7, camera: false, cost: { iron: 0, silicon: 0, aether: 0 }, color: "#35e5ff", glyph: "▣",
    description: "The colony core. Boot ARK-OS here once it has power.", source: "core",
  },
  {
    id: "power_cell", name: "Starter Power Cell", w: 2, h: 2, hp: 120, powerDraw: 0, powerGen: 40,
    tflops: 0, vision: 3, camera: false, cost: { iron: 5, silicon: 3, aether: 0 }, color: "#7dff9b",
    glyph: "⚡", description: "Generates 40 power for the grid.", source: "core",
  },
  {
    id: "drone_bay", name: "Drone Bay", w: 2, h: 2, hp: 200, powerDraw: 10, powerGen: 0, tflops: 0,
    vision: 4, camera: false, cost: { iron: 8, silicon: 4, aether: 0 }, color: "#ffb238", glyph: "⬡",
    description: "Fabricates drones and stores what they haul. First bay ships with a Scarab.",
    source: "core",
  },
  {
    id: "data_rack", name: "Data Center Rack", w: 1, h: 2, hp: 100, powerDraw: 15, powerGen: 0,
    tflops: 10, vision: 3, camera: false, cost: { iron: 6, silicon: 6, aether: 0 }, color: "#a66bff",
    glyph: "▤", description: "+10 TFLOPS of compute for ARK-OS.", source: "core",
  },
  {
    id: "camera_pylon", name: "Camera Pylon", w: 1, h: 1, hp: 40, powerDraw: 5, powerGen: 0, tflops: 0,
    vision: 8, camera: true, cost: { iron: 3, silicon: 2, aether: 0 }, color: "#ff6b8b", glyph: "◉",
    description: "Wide vision and a live CCTV feed.", source: "core",
  },
  {
    id: "synth_pod", name: "Synth Pod", w: 2, h: 2, hp: 250, powerDraw: 20, powerGen: 0, tflops: 0,
    vision: 4, camera: false, cost: { iron: 10, silicon: 8, aether: 4 }, color: "#dff6ff", glyph: "◈",
    description: "Containment pod for the articulated Synth. Click it to fit gear.", source: "core",
  },
];

export const CORE_UNITS: UnitSpec[] = [
  {
    id: "scarab", name: "Scarab", role: "miner", hp: 60, speed: 3, powerDraw: 5, capacity: 4, vision: 4,
    cost: { iron: 4, silicon: 2, aether: 0 }, color: "#ffb238",
    description: "Mining drone. Hauls ore back to the nearest bay.", source: "core",
  },
  {
    id: "wisp", name: "Wisp", role: "scout", hp: 40, speed: 6, powerDraw: 5, capacity: 1, vision: 7,
    cost: { iron: 3, silicon: 4, aether: 0 }, color: "#35e5ff",
    description: "Fast recon drone with long sight.", source: "core",
  },
];

export const CORE_GEAR: GearSpec[] = [
  {
    id: "matte_trench", name: "Matte-Leather Trench", slot: "coat", effect: "droneSpeed", value: 20,
    cost: { iron: 2, silicon: 6, aether: 0 }, color: "#1b1d24",
    description: "Command presence. Drones move 20% faster.", source: "core",
  },
  {
    id: "neural_veil", name: "Conductive Neural-Lace Veil", slot: "veil", effect: "tflops", value: 5,
    cost: { iron: 0, silicon: 4, aether: 3 }, color: "#35e5ff",
    description: "Links the Synth to the mainframe. +5 TFLOPS.", source: "core",
  },
];
