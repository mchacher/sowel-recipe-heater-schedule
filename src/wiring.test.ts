import { describe, expect, it } from "vitest";
import { hasCommand, orderFor, readWiring } from "./wiring.js";
import { PILOT_ALL } from "./testing/ctx.testing.js";

describe("readWiring and orderFor", () => {
  it("sends the mode itself to a pilot heater", () => {
    const w = readWiring([{ alias: "pilot_wire_mode", enumValues: PILOT_ALL }]);
    expect(w).toMatchObject({ kind: "pilot", alias: "pilot_wire_mode" });
    expect(orderFor(w, "comfort_minus_1")).toEqual({
      kind: "send",
      alias: "pilot_wire_mode",
      value: "comfort_minus_1",
      folded: false,
    });
  });

  it("does not send a mode the module does not declare", () => {
    const w = readWiring([
      { alias: "pilot_wire_mode", enumValues: PILOT_ALL.filter((m) => m !== "comfort_minus_2") },
    ]);
    expect(orderFor(w, "comfort_minus_2")).toEqual({ kind: "unsupported" });
    expect(orderFor(w, "eco").kind).toBe("send");
  });

  it("accepts all six modes when the module declares none", () => {
    const w = readWiring([{ alias: "pilot_wire_mode" }]);
    expect(w).toEqual({ kind: "pilot", alias: "pilot_wire_mode", accepted: PILOT_ALL });
  });

  it("ignores declared values outside the vocabulary", () => {
    const w = readWiring([{ alias: "pilot_wire_mode", enumValues: ["antifrost", "eco"] }]);
    expect(w).toEqual({ kind: "pilot", alias: "pilot_wire_mode", accepted: ["eco"] });
  });

  it("folds the modes to comfort / eco on a relay heater", () => {
    const w = readWiring([{ alias: "state", enumValues: ["ON", "OFF"] }]);
    expect(orderFor(w, "comfort")).toMatchObject({ alias: "state", value: "OFF", folded: false });
    expect(orderFor(w, "comfort_minus_2")).toMatchObject({ value: "OFF", folded: true });
    expect(orderFor(w, "eco")).toMatchObject({ value: "ON", folded: false });
    expect(orderFor(w, "frost_protection")).toMatchObject({ value: "ON", folded: true });
    expect(orderFor(w, "off")).toMatchObject({ value: "ON", folded: true });
  });

  it("follows the relay order's casing", () => {
    const w = readWiring([{ alias: "state", enumValues: ["on", "off"] }]);
    expect(orderFor(w, "comfort")).toMatchObject({ value: "off" });
    expect(readWiring([{ alias: "state" }])).toEqual({ kind: "relay", on: "ON", off: "OFF" });
  });

  it("prefers the pilot wire when both orders are bound", () => {
    const w = readWiring([{ alias: "state" }, { alias: "pilot_wire_mode" }]);
    expect(w.kind).toBe("pilot");
  });

  it("finds nothing to command without either order", () => {
    const w = readWiring([{ alias: "power_on_behavior" }]);
    expect(w).toEqual({ kind: "none" });
    expect(orderFor(w, "eco")).toEqual({ kind: "none" });
  });

  it("finds the pilot-wire order by its category, whatever its alias", () => {
    const w = readWiring([
      { alias: "state" },
      { alias: "mode_fp", category: "set_pilot_wire_mode" },
    ]);
    expect(orderFor(w, "eco")).toMatchObject({ alias: "mode_fp", value: "eco" });
  });

  it("never commands `state` on a heater that reads a pilot-wire mode", () => {
    const w = readWiring(
      [{ alias: "state", enumValues: ["ON", "OFF"] }],
      [{ alias: "mode_fp", category: "pilot_wire_mode" }],
    );
    expect(w).toEqual({ kind: "pilot-readonly" });
    expect(orderFor(w, "comfort")).toEqual({ kind: "none" });
    expect(hasCommand([{ alias: "state" }], [{ alias: "pilot_wire_mode" }])).toBe(false);
  });
});
