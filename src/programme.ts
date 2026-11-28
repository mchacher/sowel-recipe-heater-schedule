/**
 * The recipe's parameters turned into a programme, and the errors that make
 * an instance invalid (spec 001, FR1). Pure: no ctx.
 */

import { isMode, type Mode } from "./modes.js";

export type Profile = "weekday" | "weekend";

export const SLOT_NUMBERS = [1, 2, 3, 4] as const;

export interface Slot {
  profile: Profile;
  /** 1 to 4, as shown in the form. */
  index: number;
  /** Minutes since local midnight. */
  start: number;
  /** Minutes since local midnight, exclusive. */
  end: number;
  /** `end <= start`: the slot runs into the next day. */
  crosses: boolean;
  mode: Mode;
}

export interface Programme {
  defaultMode: Mode;
  weekday: Slot[];
  /** The weekend slots; equal to `weekday` when the weekend follows the weekdays. */
  weekend: Slot[];
}

export const DEFAULTS = {
  defaultMode: "eco" as Mode,
  weekdayCount: "2",
  weekendCount: "same",
  slotMode: "comfort" as Mode,
};

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function parseTime(value: unknown): number | null {
  const m = typeof value === "string" ? TIME_RE.exec(value) : null;
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

export function formatTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function present(value: unknown): boolean {
  return value !== undefined && value !== null && value !== "";
}

/** A count select: `"0"`…`"4"` (a number is accepted too); `same` only for the weekend. */
function readCount(value: unknown, fallback: string, allowSame: boolean): number | "same" | null {
  const raw = present(value) ? String(value) : fallback;
  if (allowSame && raw === "same") return "same";
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 && n <= 4 ? n : null;
}

const PROFILE_NAME: Record<Profile, string> = { weekday: "Weekday", weekend: "Weekend" };

function readSlots(
  params: Record<string, unknown>,
  profile: Profile,
  count: number,
  errors: string[],
): Slot[] {
  const slots: Slot[] = [];
  for (let index = 1; index <= count; index++) {
    const prefix = `${profile}${index}`;
    const label = `${PROFILE_NAME[profile]} slot ${index}`;
    const start = parseTime(params[`${prefix}_start`]);
    const end = parseTime(params[`${prefix}_end`]);
    const rawMode = params[`${prefix}_mode`];
    const mode = present(rawMode) ? rawMode : DEFAULTS.slotMode;
    if (start === null || end === null) {
      errors.push(`${label}: a start and an end time (HH:MM) are required`);
      continue;
    }
    if (start === end) {
      errors.push(`${label}: the start and the end are the same time`);
      continue;
    }
    if (!isMode(mode)) {
      errors.push(`${label}: unknown mode "${String(mode)}"`);
      continue;
    }
    slots.push({ profile, index, start, end, crosses: end < start, mode });
  }
  return slots;
}

/** The slot as one interval on a two-day line, shifted by whole days. */
function interval(s: Slot, shiftDays: number): [number, number] {
  const offset = shiftDays * 1440;
  return [s.start + offset, (s.crosses ? s.end + 1440 : s.end) + offset];
}

function intersects(a: [number, number], b: [number, number]): boolean {
  return a[0] < b[1] && b[0] < a[1];
}

/** Two slots of one profile overlap, the tail of a midnight-crossing slot included. */
export function overlaps(a: Slot, b: Slot): boolean {
  return (
    intersects(interval(a, 0), interval(b, 0)) ||
    intersects(interval(a, 0), interval(b, 1)) ||
    intersects(interval(a, 1), interval(b, 0))
  );
}

function checkOverlaps(slots: Slot[], errors: string[]): void {
  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      if (overlaps(slots[i], slots[j])) {
        const name = PROFILE_NAME[slots[i].profile];
        errors.push(`${name} slots ${slots[i].index} and ${slots[j].index} overlap`);
      }
    }
  }
}

export interface ParseResult {
  programme: Programme;
  errors: string[];
}

export function parseProgramme(params: Record<string, unknown>): ParseResult {
  const errors: string[] = [];

  const rawDefault = present(params.defaultMode) ? params.defaultMode : DEFAULTS.defaultMode;
  let defaultMode: Mode = DEFAULTS.defaultMode;
  if (isMode(rawDefault)) defaultMode = rawDefault;
  else errors.push(`Unknown default mode "${String(rawDefault)}"`);

  const weekdayCount = readCount(params.weekdayCount, DEFAULTS.weekdayCount, false);
  let weekday: Slot[] = [];
  if (weekdayCount === null || weekdayCount === "same") {
    errors.push(`Invalid number of weekday slots "${String(params.weekdayCount)}"`);
  } else {
    weekday = readSlots(params, "weekday", weekdayCount, errors);
    checkOverlaps(weekday, errors);
  }

  const weekendCount = readCount(params.weekendCount, DEFAULTS.weekendCount, true);
  let weekend: Slot[] = [];
  if (weekendCount === null) {
    errors.push(`Invalid number of weekend slots "${String(params.weekendCount)}"`);
  } else if (weekendCount === "same") {
    weekend = weekday;
  } else {
    weekend = readSlots(params, "weekend", weekendCount, errors);
    checkOverlaps(weekend, errors);
  }

  return { programme: { defaultMode, weekday, weekend }, errors };
}
