import { describe, expect, it } from "vitest";
import { createRecipe } from "./index.js";
import { baseParams, FakeWorld } from "./testing/ctx.testing.js";

const recipe = createRecipe();

function slotDef(id: string) {
  return recipe.slots.find((s) => s.id === id);
}

describe("validate", () => {
  it("accepts pilot and relay heaters with a valid programme", () => {
    const w = new FakeWorld().pilot("h1").relay("r1");
    expect(() => recipe.validate(baseParams({ heaters: ["h1", "r1"] }), w.ctx())).not.toThrow();
  });

  it("refuses an equipment that is not a heater", () => {
    const w = new FakeWorld().add("s1", "switch", [{ alias: "state" }], "Prise");
    expect(() => recipe.validate(baseParams({ heaters: ["s1"] }), w.ctx())).toThrow(
      '"Prise" is not a heater',
    );
  });

  it("refuses a heater with nothing to command", () => {
    const w = new FakeWorld().add("h1", "heater", [], "Salon");
    expect(() => recipe.validate(baseParams(), w.ctx())).toThrow(
      '"Salon" has no pilot-wire mode or state order to command',
    );
  });

  it("refuses overlapping slots", () => {
    const w = new FakeWorld().pilot("h1");
    expect(() => recipe.validate(baseParams({ weekday2_start: "08:00" }), w.ctx())).toThrow(
      "Weekday slots 1 and 2 overlap",
    );
  });

  it("refuses a heater that does not exist", () => {
    const w = new FakeWorld();
    expect(() => recipe.validate(baseParams({ heaters: ["gone"] }), w.ctx())).toThrow(
      "Heater gone not found",
    );
  });

  it("refuses a heater reading a pilot-wire mode without its order", () => {
    const w = new FakeWorld().add("h1", "heater", [{ alias: "state" }], "Chambre", [
      { alias: "pilot_wire_mode", category: "pilot_wire_mode" },
    ]);
    expect(() => recipe.validate(baseParams(), w.ctx())).toThrow(
      '"Chambre" has no pilot-wire mode or state order to command',
    );
  });

  it("refuses an instance without a heater", () => {
    const w = new FakeWorld();
    expect(() => recipe.validate(baseParams({ heaters: [] }), w.ctx())).toThrow(
      "At least one heater is required",
    );
  });
});

describe("slots", () => {
  it("hides weekday slot 3 while fewer than three slots are asked", () => {
    expect(slotDef("weekday3_start")?.hiddenWhen).toEqual({
      slot: "weekdayCount",
      equals: ["0", "1", "2"],
    });
  });

  it("hides every weekend slot while the weekend follows the weekdays", () => {
    expect(slotDef("weekend1_mode")?.hiddenWhen).toEqual({
      slot: "weekendCount",
      equals: ["same", "0"],
    });
  });

  it("keeps every slot field in a group holding a required field", () => {
    const groups = new Set(recipe.slots.map((s) => s.group).filter(Boolean));
    for (const g of groups) {
      expect(
        recipe.slots.some((s) => s.group === g && s.required),
        String(g),
      ).toBe(true);
    }
    expect(slotDef("weekday4_mode")?.group).toBe("weekday");
  });

  it("offers the zone's heaters and those below it", () => {
    expect(slotDef("heaters")?.constraints).toEqual({
      equipmentType: "heater",
      includeDescendants: true,
    });
  });

  it("translates every slot in French", () => {
    const fr = recipe.i18n?.fr?.slots ?? {};
    for (const s of recipe.slots) expect(fr[s.id], s.id).toBeDefined();
    for (const s of recipe.slots.filter((x) => x.type === "select")) {
      for (const o of s.options ?? [])
        expect(fr[s.id].options?.[o.value], `${s.id}.${o.value}`).toBeDefined();
    }
  });
});
