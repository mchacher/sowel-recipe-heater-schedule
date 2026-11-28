/**
 * The running instance (spec 001, FR3 to FR7): a 30-second tick reads the
 * programmed mode, and the heaters get an order only when it changes, and at
 * start. The only module that touches the ctx. Never throws.
 */

import { isComfortFamily, MODE_LABEL_FR, type Mode } from "./modes.js";
import { formatTime, type Programme, type Slot } from "./programme.js";
import { nextChange, programmedModeAt } from "./schedule.js";
import type { RecipeContext } from "./sowel-types.js";
import { orderFor, readWiring } from "./wiring.js";

export const TICK_MS = 30_000;
/** A dispatch the core never answers counts as a failure after this long (the core has no timeout). */
export const DISPATCH_TIMEOUT_MS = 20_000;
/** A clock going back by up to this much within the day is waited out (DST); further back is a correction, followed at once. */
const MAX_WAIT_BACK_MIN = 65;

const DAY_FR = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];

export interface RunnerOptions {
  tickMs?: number;
  now?: () => Date;
}

export interface Runner {
  stop(): void;
}

function sourceKey(slot: Slot | null): string {
  return slot ? `${slot.profile} ${slot.index}` : "default";
}

function sourceLabel(slot: Slot | null): string {
  if (!slot) return "mode par défaut";
  return `${slot.profile === "weekday" ? "semaine" : "week-end"}, plage ${slot.index}`;
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function untilLabel(now: Date, at: Date, minutes: number): string {
  const time = formatTime(minutes);
  return sameDay(now, at) ? time : `${DAY_FR[at.getDay()]} ${time}`;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("pas de réponse")), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export function startRunner(
  ctx: RecipeContext,
  heaterIds: readonly string[],
  programme: Programme,
  options: RunnerOptions = {},
): Runner {
  const now = options.now ?? (() => new Date());
  const tickMs = options.tickMs ?? TICK_MS;

  let stopped = false;
  let currentMode: Mode | null = null;
  /** Bumped at each programmed-mode change: a late answer for an older mode is ignored. */
  let generation = 0;
  let pending = new Set<string>();
  let sending = false;
  /** The latest wall-clock minute seen today: a clock going back (autumn DST) is waited out. */
  let highWater: { date: Date; minute: number } | null = null;

  const failing = new Set<string>();
  const onceKeys = new Set<string>();

  const nameOf = (id: string): string => ctx.equipmentManager.getById(id)?.name ?? id;

  function logOnce(key: string, message: string, level: "info" | "warn" | "error"): void {
    if (onceKeys.has(key)) return;
    onceKeys.add(key);
    ctx.log(message, level);
  }

  async function sendPending(): Promise<void> {
    if (sending || pending.size === 0 || currentMode === null) return;
    sending = true;
    const gen = generation;
    const mode = currentMode;
    try {
      for (const id of [...pending]) {
        if (stopped || gen !== generation) return;
        const wiring = readWiring(
          ctx.equipmentManager.getOrderBindingsWithDetails(id),
          ctx.equipmentManager.getDataBindingsWithValues(id),
        );
        const order = orderFor(wiring, mode);
        if (order.kind === "none") {
          logOnce(
            `none|${id}`,
            `${nameOf(id)} : aucune commande de mode, rien n'est envoyé`,
            "error",
          );
          pending.delete(id);
          continue;
        }
        if (order.kind === "unsupported") {
          logOnce(
            `unsupported|${id}|${mode}`,
            `${nameOf(id)} n'accepte pas le mode ${MODE_LABEL_FR[mode]} : il garde son mode`,
            "warn",
          );
          pending.delete(id);
          continue;
        }
        if (order.folded) {
          logOnce(
            `folded|${id}`,
            `${nameOf(id)} est sur relais : ${MODE_LABEL_FR[mode]} devient ${isComfortFamily(mode) ? "Confort" : "Éco"}`,
            "info",
          );
        }
        let ok = false;
        let reason = "échec";
        try {
          const res = await withTimeout(
            ctx.dispatchOrder(id, order.alias, order.value),
            DISPATCH_TIMEOUT_MS,
          );
          ok = !!res && res.success !== false;
          if (!ok) reason = res?.error ?? reason;
        } catch (err: unknown) {
          reason = err instanceof Error ? err.message : String(err);
        }
        if (stopped || gen !== generation) return;
        if (ok) {
          pending.delete(id);
          if (failing.delete(id))
            ctx.log(`${nameOf(id)} : commande reçue (${MODE_LABEL_FR[mode]})`);
        } else if (!failing.has(id)) {
          failing.add(id);
          ctx.log(
            `${nameOf(id)} : ${MODE_LABEL_FR[mode]} non appliqué (${reason}), nouvel essai`,
            "error",
          );
        }
      }
    } finally {
      sending = false;
      // A mode change during this send: serve it now rather than at the next tick.
      if (!stopped && gen !== generation && pending.size > 0) void sendPending();
    }
  }

  function tick(): void {
    if (stopped) return;
    try {
      const date = now();
      const minute = date.getHours() * 60 + date.getMinutes();
      if (
        highWater &&
        sameDay(highWater.date, date) &&
        minute < highWater.minute &&
        highWater.minute - minute <= MAX_WAIT_BACK_MIN
      ) {
        // The clock went back within the day (autumn DST): no boundary is replayed.
        void sendPending();
        return;
      }
      highWater = { date, minute };

      const { mode, slot } = programmedModeAt(programme, date);
      if (mode !== currentMode) {
        currentMode = mode;
        generation++;
        pending = new Set(heaterIds);
        // A heater failing under the previous mode starts afresh.
        failing.clear();
        const next = nextChange(programme, date);
        ctx.log(
          next
            ? `${MODE_LABEL_FR[mode]} jusqu'à ${untilLabel(date, next.at, next.minutes)} (${sourceLabel(slot)})`
            : `${MODE_LABEL_FR[mode]} (${sourceLabel(slot)})`,
        );
        ctx.state.set("currentMode", mode);
        ctx.state.set("currentSource", sourceKey(slot));
        ctx.state.set(
          "nextChange",
          next
            ? {
                at: next.at.toISOString(),
                time: formatTime(next.minutes),
                mode: next.mode,
              }
            : null,
        );
      }
      void sendPending();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      logOnce(`tick|${msg}`, `Erreur de programmation : ${msg}`, "error");
    }
  }

  tick();
  const timer = setInterval(tick, tickMs);

  return {
    stop(): void {
      stopped = true;
      clearInterval(timer);
    },
  };
}
