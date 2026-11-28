/**
 * What a heater receives for a mode, from its bindings (spec 001, FR4).
 *
 * The wiring rule is core spec 217's (`resolveHeaterState`): a heater is
 * `pilot` as soon as a pilot-wire data point (category `pilot_wire_mode`) or
 * order (category `set_pilot_wire_mode`) is bound, and its `state` is then
 * ignored, never commanded: on a pilot-wire module it does not mean comfort
 * or eco. Otherwise a `state` order makes a relay heater (relay ON = eco,
 * OFF = comfort). The alias is a fallback for a binding without category.
 * Pure.
 */

import { isComfortFamily, MODES, type Mode } from "./modes.js";
import type { DataBindingLike, OrderBindingLike } from "./sowel-types.js";

export const PILOT_ALIAS = "pilot_wire_mode";
export const PILOT_DATA_CATEGORY = "pilot_wire_mode";
export const PILOT_ORDER_CATEGORY = "set_pilot_wire_mode";
export const RELAY_ALIAS = "state";

export type Wiring =
  | { kind: "pilot"; alias: string; accepted: readonly Mode[] }
  /** Pilot-wire mode read but no pilot-wire order bound: nothing to command. */
  | { kind: "pilot-readonly" }
  | { kind: "relay"; on: string; off: string }
  | { kind: "none" };

export type HeaterOrder =
  | { kind: "send"; alias: string; value: string; folded: boolean }
  | { kind: "unsupported" }
  | { kind: "none" };

function cased(enumValues: string[] | undefined, word: "on" | "off"): string {
  return enumValues?.find((v) => v.toLowerCase() === word) ?? word.toUpperCase();
}

export function readWiring(
  orders: readonly OrderBindingLike[],
  data: readonly DataBindingLike[] = [],
): Wiring {
  const pilotOrder =
    orders.find((o) => o.category === PILOT_ORDER_CATEGORY) ??
    orders.find((o) => o.alias === PILOT_ALIAS);
  if (pilotOrder) {
    // Declared values outside the vocabulary are not offered; none declared, all six.
    const declared = pilotOrder.enumValues;
    const accepted =
      declared && declared.length > 0 ? MODES.filter((m) => declared.includes(m)) : MODES;
    return { kind: "pilot", alias: pilotOrder.alias, accepted };
  }
  const pilotData = data.some((d) => d.category === PILOT_DATA_CATEGORY || d.alias === PILOT_ALIAS);
  if (pilotData) return { kind: "pilot-readonly" };
  const relay = orders.find((o) => o.alias === RELAY_ALIAS);
  if (relay) {
    return {
      kind: "relay",
      on: cased(relay.enumValues, "on"),
      off: cased(relay.enumValues, "off"),
    };
  }
  return { kind: "none" };
}

export function orderFor(wiring: Wiring, mode: Mode): HeaterOrder {
  switch (wiring.kind) {
    case "pilot":
      return wiring.accepted.includes(mode)
        ? { kind: "send", alias: wiring.alias, value: mode, folded: false }
        : { kind: "unsupported" };
    case "relay": {
      const comfort = isComfortFamily(mode);
      return {
        kind: "send",
        alias: RELAY_ALIAS,
        value: comfort ? wiring.off : wiring.on,
        folded: mode !== "comfort" && mode !== "eco",
      };
    }
    default:
      return { kind: "none" };
  }
}

/** Whether a heater has something the recipe can command. */
export function hasCommand(
  orders: readonly OrderBindingLike[],
  data: readonly DataBindingLike[] = [],
): boolean {
  const kind = readWiring(orders, data).kind;
  return kind === "pilot" || kind === "relay";
}
