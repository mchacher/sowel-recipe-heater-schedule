/**
 * The programmed mode at a local date-time, and the next time it changes
 * (spec 001, FR2). Pure: the clock is a parameter.
 */

import type { Mode } from "./modes.js";
import type { Programme, Slot } from "./programme.js";

export interface Programmed {
  mode: Mode;
  /** The slot giving the mode, or null for the default mode. */
  slot: Slot | null;
}

function isWeekend(dayOfWeek: number): boolean {
  return dayOfWeek === 0 || dayOfWeek === 6;
}

export function slotsFor(programme: Programme, dayOfWeek: number): Slot[] {
  return isWeekend(dayOfWeek) ? programme.weekend : programme.weekday;
}

/**
 * Today's slots first; then a midnight-crossing slot of yesterday still
 * running; then the default mode. Today wins over yesterday's spill-over.
 */
export function programmedModeAt(programme: Programme, date: Date): Programmed {
  const t = date.getHours() * 60 + date.getMinutes();
  const day = date.getDay();
  const today = slotsFor(programme, day).find((s) =>
    s.crosses ? t >= s.start : t >= s.start && t < s.end,
  );
  if (today) return { mode: today.mode, slot: today };
  const yesterday = slotsFor(programme, (day + 6) % 7).find((s) => s.crosses && t < s.end);
  if (yesterday) return { mode: yesterday.mode, slot: yesterday };
  return { mode: programme.defaultMode, slot: null };
}

export interface NextChange {
  at: Date;
  mode: Mode;
  /** The boundary as programmed, minutes since midnight: `at` moves on a skipped DST hour, this does not. */
  minutes: number;
}

function at(base: Date, dayOffset: number, minutes: number): Date {
  return new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate() + dayOffset,
    Math.floor(minutes / 60),
    minutes % 60,
  );
}

/**
 * The first slot boundary within the next seven days where the programmed
 * mode differs from the one at `now`; null when it never changes.
 */
export function nextChange(programme: Programme, now: Date): NextChange | null {
  const current = programmedModeAt(programme, now).mode;
  const candidates: { at: Date; minutes: number }[] = [];
  // From yesterday: the end of a slot that crossed last midnight is a boundary today.
  for (let d = -1; d <= 7; d++) {
    const day = at(now, d, 0).getDay();
    for (const s of slotsFor(programme, day)) {
      candidates.push({ at: at(now, d, s.start), minutes: s.start });
      candidates.push({ at: at(now, s.crosses ? d + 1 : d, s.end), minutes: s.end });
    }
  }
  const limit = now.getTime() + 7 * 24 * 3600 * 1000;
  const sorted = candidates
    .filter((c) => c.at.getTime() > now.getTime() && c.at.getTime() <= limit)
    .sort((a, b) => a.at.getTime() - b.at.getTime());
  for (const c of sorted) {
    const mode = programmedModeAt(programme, c.at).mode;
    if (mode !== current) return { at: c.at, mode, minutes: c.minutes };
  }
  return null;
}
