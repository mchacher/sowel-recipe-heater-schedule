/**
 * The pilot-wire modes, in the Sowel core's vocabulary (core spec 217,
 * `src/shared/heater-contract.ts`). Never a vendor's spelling: the
 * Zigbee2MQTT plugin translates `comfort_-1` to `comfort_minus_1`.
 */

export const MODES = [
  "comfort",
  "comfort_minus_1",
  "comfort_minus_2",
  "eco",
  "frost_protection",
  "off",
] as const;

export type Mode = (typeof MODES)[number];

export const MODE_LABEL_EN: Record<Mode, string> = {
  comfort: "Comfort",
  comfort_minus_1: "Comfort -1 °C",
  comfort_minus_2: "Comfort -2 °C",
  eco: "Eco",
  frost_protection: "Frost protection",
  off: "Off",
};

export const MODE_LABEL_FR: Record<Mode, string> = {
  comfort: "Confort",
  comfort_minus_1: "Confort -1 °C",
  comfort_minus_2: "Confort -2 °C",
  eco: "Éco",
  frost_protection: "Hors-gel",
  off: "Arrêt",
};

export function isMode(value: unknown): value is Mode {
  return typeof value === "string" && (MODES as readonly string[]).includes(value);
}

/** The modes a relay heater renders as comfort (relay OFF). */
export function isComfortFamily(mode: Mode): boolean {
  return mode === "comfort" || mode === "comfort_minus_1" || mode === "comfort_minus_2";
}
