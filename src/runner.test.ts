import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseProgramme } from "./programme.js";
import { DISPATCH_TIMEOUT_MS, startRunner, TICK_MS, type Runner } from "./runner.js";
import { baseParams, FakeWorld, flush, local, PILOT_ALL } from "./testing/ctx.testing.js";

let runner: Runner | null = null;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  runner?.stop();
  runner = null;
  vi.useRealTimers();
});

function start(world: FakeWorld, heaters: string[], extra: Record<string, unknown> = {}): void {
  const { programme, errors } = parseProgramme(baseParams(extra));
  expect(errors).toEqual([]);
  runner = startRunner(world.ctx(), heaters, programme);
}

async function advance(ms: number): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms);
  await flush();
}

describe("runner", () => {
  it("sends the current mode to every heater at start", async () => {
    vi.setSystemTime(local(1, "07:00", 11));
    const w = new FakeWorld().pilot("h1").pilot("h2");
    start(w, ["h1", "h2"]);
    await flush();
    expect(w.orders).toEqual([
      { equipmentId: "h1", alias: "pilot_wire_mode", value: "comfort" },
      { equipmentId: "h2", alias: "pilot_wire_mode", value: "comfort" },
    ]);
    expect(w.state.get("currentMode")).toBe("comfort");
    expect(w.state.get("currentSource")).toBe("weekday 1");
    expect(w.state.get("nextChange")).toMatchObject({ time: "08:30", mode: "eco" });
    expect(w.logs[0].message).toBe("Confort jusqu'à 08:30 (semaine, plage 1)");
  });

  it("sends nothing while the programmed mode does not change", async () => {
    vi.setSystemTime(local(1, "07:00", 11));
    const w = new FakeWorld().pilot("h1");
    start(w, ["h1"]);
    await flush();
    await advance(20 * TICK_MS);
    expect(w.orders).toHaveLength(1);
  });

  it("sends the new mode once at a boundary, with one log line", async () => {
    vi.setSystemTime(local(1, "08:29", 11));
    const w = new FakeWorld().pilot("h1");
    start(w, ["h1"]);
    await flush();
    await advance(2 * 60_000);
    expect(w.ordersTo("h1")).toEqual(["comfort", "eco"]);
    expect(w.logs.map((l) => l.message)).toEqual([
      "Confort jusqu'à 08:30 (semaine, plage 1)",
      "Éco jusqu'à 18:00 (mode par défaut)",
    ]);
  });

  it("keeps a manual mode across a boundary between slots of the same mode", async () => {
    vi.setSystemTime(local(1, "07:00", 11));
    const w = new FakeWorld().pilot("h1");
    start(w, ["h1"], {
      weekday1_start: "06:00",
      weekday1_end: "08:00",
      weekday2_start: "08:00",
      weekday2_end: "09:00",
    });
    await flush();
    await advance(90 * 60_000); // 08:30, past the shared boundary
    expect(w.ordersTo("h1")).toEqual(["comfort"]);
  });

  it("retries a failed send each tick, logging the error and the recovery once", async () => {
    vi.setSystemTime(local(1, "07:00", 11));
    const w = new FakeWorld().pilot("h1");
    let fail = 3;
    w.answer = () => (fail-- > 0 ? { success: false, error: "device offline" } : undefined);
    start(w, ["h1"]);
    await flush();
    await advance(5 * TICK_MS);
    expect(w.ordersTo("h1")).toEqual(["comfort", "comfort", "comfort", "comfort"]);
    expect(w.logsAt("error")).toEqual(["h1 : Confort non appliqué (device offline), nouvel essai"]);
    expect(w.logs.at(-1)?.message).toBe("h1 : commande reçue (Confort)");
  });

  it("treats a thrown dispatch as a failure", async () => {
    vi.setSystemTime(local(1, "07:00", 11));
    const w = new FakeWorld().pilot("h1");
    w.answer = () => "throw";
    start(w, ["h1"]);
    await flush();
    expect(w.logsAt("error")[0]).toMatch(/integration unavailable/);
  });

  it("serves the other heaters when one does not accept the mode", async () => {
    vi.setSystemTime(local(1, "07:00", 11));
    const w = new FakeWorld()
      .pilot(
        "h1",
        PILOT_ALL.filter((m) => m !== "comfort_minus_1"),
      )
      .pilot("h2");
    start(w, ["h1", "h2"], { weekday1_mode: "comfort_minus_1" });
    await flush();
    await advance(3 * TICK_MS);
    expect(w.ordersTo("h1")).toEqual([]);
    expect(w.ordersTo("h2")).toEqual(["comfort_minus_1"]);
    expect(w.logsAt("warn")).toEqual([
      "h1 n'accepte pas le mode Confort -1 °C : il garde son mode",
    ]);
  });

  it("folds the mode on a relay heater and says so once", async () => {
    vi.setSystemTime(local(1, "07:00", 11));
    const w = new FakeWorld().relay("r1");
    start(w, ["r1"], { weekday1_mode: "comfort_minus_2", defaultMode: "frost_protection" });
    await flush();
    await advance(100 * 60_000); // 08:40, default mode
    expect(w.ordersTo("r1")).toEqual(["OFF", "ON"]);
    expect(w.logs.filter((l) => l.message.includes("sur relais")).map((l) => l.message)).toEqual([
      "r1 est sur relais : Confort -2 °C devient Confort",
    ]);
  });

  it("logs a heater left without a command once and sends nothing", async () => {
    vi.setSystemTime(local(1, "07:00", 11));
    const w = new FakeWorld().add("h1", "heater", []);
    start(w, ["h1"]);
    await flush();
    await advance(3 * TICK_MS);
    expect(w.orders).toEqual([]);
    expect(w.logsAt("error")).toEqual(["h1 : aucune commande de mode, rien n'est envoyé"]);
  });

  it("stops its timer and sends nothing after stop()", async () => {
    vi.setSystemTime(local(1, "08:29", 11));
    const w = new FakeWorld().pilot("h1");
    start(w, ["h1"]);
    await flush();
    runner?.stop();
    await advance(10 * 60_000);
    expect(w.ordersTo("h1")).toEqual(["comfort"]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("applies a boundary in the skipped spring hour at 03:00 (Europe/Paris)", async () => {
    expect(process.env.TZ).toBe("Europe/Paris");
    vi.setSystemTime(new Date("2027-03-28T00:58:00Z")); // Sunday 01:58 CET
    const w = new FakeWorld().pilot("h1");
    start(w, ["h1"], {
      weekendCount: "1",
      weekend1_start: "02:30",
      weekend1_end: "09:00",
      weekend1_mode: "comfort",
    });
    await flush();
    expect(w.ordersTo("h1")).toEqual(["eco"]);
    await advance(3 * 60_000); // 03:01 CEST
    expect(w.ordersTo("h1")).toEqual(["eco", "comfort"]);
  });

  it("does not replay a boundary in the repeated autumn hour (Europe/Paris)", async () => {
    vi.setSystemTime(new Date("2026-10-25T00:20:00Z")); // Sunday 02:20 CEST
    const w = new FakeWorld().pilot("h1");
    start(w, ["h1"], {
      weekendCount: "1",
      weekend1_start: "02:30",
      weekend1_end: "09:00",
      weekend1_mode: "comfort",
    });
    await flush();
    await advance(11 * 60_000); // 02:31 CEST
    expect(w.ordersTo("h1")).toEqual(["eco", "comfort"]);
    await advance(30 * 60_000); // 02:01 CET, the clock went back
    expect(w.ordersTo("h1")).toEqual(["eco", "comfort"]);
  });

  it("serves a mode change arriving during a send without waiting a tick", async () => {
    vi.setSystemTime(new Date(2026, 11, 1, 8, 29, 45));
    const w = new FakeWorld().pilot("h1").pilot("h2");
    w.answer = (c) => (c.value === "comfort" ? "hang" : undefined);
    start(w, ["h1", "h2"]);
    await flush();
    await advance(DISPATCH_TIMEOUT_MS); // 08:30:05: h1 timed out, h2 sent and still pending
    expect(w.ordersTo("h2")).toEqual(["comfort"]);
    await advance(10_000); // 08:30:15 tick: eco programmed while h2 is pending
    expect(w.ordersTo("h1")).toEqual(["comfort"]);
    w.held[1]({ success: true });
    await flush();
    expect(w.ordersTo("h1")).toEqual(["comfort", "eco"]);
    expect(w.ordersTo("h2")).toEqual(["comfort", "eco"]);
  });

  it("drops a late answer after stop()", async () => {
    vi.setSystemTime(local(1, "07:00", 11));
    const w = new FakeWorld().pilot("h1");
    w.answer = () => "hang";
    start(w, ["h1"]);
    await flush();
    runner?.stop();
    w.held[0]({ success: false, error: "late" });
    await flush();
    expect(w.logsAt("error")).toEqual([]);
  });

  it("counts a dispatch that never answers as a failure and retries", async () => {
    vi.setSystemTime(local(1, "07:00", 11));
    const w = new FakeWorld().pilot("h1");
    let first = true;
    w.answer = () => {
      if (first) {
        first = false;
        return "hang";
      }
      return undefined;
    };
    start(w, ["h1"]);
    await flush();
    await advance(DISPATCH_TIMEOUT_MS);
    expect(w.logsAt("error")).toEqual(["h1 : Confort non appliqué (pas de réponse), nouvel essai"]);
    await advance(TICK_MS);
    expect(w.ordersTo("h1")).toEqual(["comfort", "comfort"]);
    expect(w.logs.at(-1)?.message).toBe("h1 : commande reçue (Confort)");
  });

  it("follows at once a clock set back by more than an hour", async () => {
    vi.setSystemTime(local(1, "11:00", 11));
    const w = new FakeWorld().pilot("h1");
    start(w, ["h1"]);
    await flush();
    expect(w.ordersTo("h1")).toEqual(["eco"]);
    vi.setSystemTime(local(1, "07:00", 11)); // NTP correction, 4 h back
    await advance(TICK_MS);
    expect(w.ordersTo("h1")).toEqual(["eco", "comfort"]);
  });
});
