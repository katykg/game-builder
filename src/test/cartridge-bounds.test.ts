import { describe, expect, it } from "vitest";

import { validateBuilding, validateCartridge, validateUnit } from "@/engine/validate";

const unit = (over: Record<string, unknown> = {}) => ({
  id: "test_drone", name: "Tester", role: "miner", hp: 100, speed: 4, powerDraw: 10,
  cost: { iron: 5, silicon: 2 }, ...over,
});
const building = (over: Record<string, unknown> = {}) => ({
  id: "test_tower", name: "Tower", hp: 100, powerDraw: 10, cost: { iron: 5 }, ...over,
});

describe("cartridge balance bounds", () => {
  it("accepts hp from 20 to 500 and rejects values outside", () => {
    expect(validateUnit(unit({ hp: 20 })).ok).toBe(true);
    expect(validateUnit(unit({ hp: 500 })).ok).toBe(true);
    expect(validateUnit(unit({ hp: 19 })).ok).toBe(false);
    expect(validateUnit(unit({ hp: 501 })).ok).toBe(false);
    expect(validateBuilding(building({ hp: 501 })).ok).toBe(false);
  });

  it("accepts speed from 1 to 8 and rejects values outside", () => {
    expect(validateUnit(unit({ speed: 1 })).ok).toBe(true);
    expect(validateUnit(unit({ speed: 8 })).ok).toBe(true);
    expect(validateUnit(unit({ speed: 0.5 })).ok).toBe(false);
    expect(validateUnit(unit({ speed: 9 })).ok).toBe(false);
  });

  it("accepts powerDraw from 5 to 100 and rejects values outside", () => {
    expect(validateUnit(unit({ powerDraw: 5 })).ok).toBe(true);
    expect(validateBuilding(building({ powerDraw: 100 })).ok).toBe(true);
    expect(validateUnit(unit({ powerDraw: 4 })).ok).toBe(false);
    expect(validateBuilding(building({ powerDraw: 101 })).ok).toBe(false);
  });

  it("rejects a cartridge that reuses a built-in id", () => {
    const res = validateCartridge({ cartridge: "x", units: [unit({ id: "scarab" })] }, new Set(["scarab"]));
    expect(res.ok).toBe(false);
  });

  it("rejects the whole cartridge when one module is out of bounds", () => {
    const res = validateCartridge(
      { cartridge: "x", units: [unit(), unit({ id: "fast_one", speed: 20 })] }, new Set(),
    );
    expect(res.ok).toBe(false);
  });
});
