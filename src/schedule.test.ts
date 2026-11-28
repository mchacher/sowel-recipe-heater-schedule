import { describe, expect, it } from "vitest";
import { parseProgramme } from "./programme.js";
import { nextChange, programmedModeAt } from "./schedule.js";
import { baseParams, local } from "./testing/ctx.testing.js";

// 2026-11: 27 Friday, 28 Saturday, 29 Sunday, 30 Monday; December 1 is a Tuesday.
const tuesday = (hhmm: string) => local(1, hhmm, 11);

function prog(extra: Record<string, unknown> = {}) {
  const { programme, errors } = parseProgramme(baseParams(extra));
  expect(errors).toEqual([]);
  return programme;
}

describe("programmedModeAt", () => {
  it("gives the slot's mode inside a weekday slot", () => {
    const r = programmedModeAt(prog(), tuesday("07:00"));
    expect(r.mode).toBe("comfort");
    expect(r.slot).toMatchObject({ profile: "weekday", index: 1 });
  });

  it("gives the default mode outside the slots", () => {
    const r = programmedModeAt(prog(), tuesday("10:00"));
    expect(r).toEqual({ mode: "eco", slot: null });
  });

  it("treats the start as inside and the end as outside", () => {
    expect(programmedModeAt(prog(), tuesday("06:30")).mode).toBe("comfort");
    expect(programmedModeAt(prog(), tuesday("06:29")).mode).toBe("eco");
    expect(programmedModeAt(prog(), tuesday("08:30")).mode).toBe("eco");
  });

  it("carries a Friday night slot into Saturday morning", () => {
    const p = prog({
      weekdayCount: "1",
      weekday1_start: "22:00",
      weekday1_end: "07:00",
      weekday1_mode: "frost_protection",
      weekendCount: "0",
    });
    expect(programmedModeAt(p, local(28, "05:00")).mode).toBe("frost_protection");
    expect(programmedModeAt(p, local(28, "07:00")).mode).toBe("eco");
  });

  it("lets today's slot win over yesterday's spill-over", () => {
    const p = prog({
      weekdayCount: "1",
      weekday1_start: "22:00",
      weekday1_end: "07:00",
      weekday1_mode: "eco",
      defaultMode: "off",
      weekendCount: "1",
      weekend1_start: "06:00",
      weekend1_end: "10:00",
      weekend1_mode: "comfort",
    });
    expect(programmedModeAt(p, local(28, "05:59")).mode).toBe("eco");
    expect(programmedModeAt(p, local(28, "06:30"))).toMatchObject({
      mode: "comfort",
      slot: { profile: "weekend" },
    });
  });

  it("carries a Sunday night weekend slot into Monday", () => {
    const p = prog({
      weekendCount: "1",
      weekend1_start: "23:00",
      weekend1_end: "01:00",
      weekend1_mode: "comfort_minus_2",
    });
    expect(programmedModeAt(p, local(30, "00:30")).mode).toBe("comfort_minus_2");
  });

  it("ends a slot at midnight when its end is 00:00", () => {
    const p = prog({ weekdayCount: "1", weekday1_start: "22:00", weekday1_end: "00:00" });
    expect(programmedModeAt(p, tuesday("23:59")).mode).toBe("comfort");
    expect(programmedModeAt(p, local(2, "00:00", 11)).mode).toBe("eco");
  });

  it("applies the weekday slots at the weekend with `same`", () => {
    expect(programmedModeAt(prog(), local(29, "07:00")).mode).toBe("comfort");
  });
});

describe("nextChange", () => {
  it("gives the end of the current slot", () => {
    const n = nextChange(prog(), tuesday("07:00"));
    expect(n?.mode).toBe("eco");
    expect(n?.at.getHours()).toBe(8);
    expect(n?.at.getMinutes()).toBe(30);
  });

  it("looks past Friday evening into a different weekend", () => {
    const p = prog({ weekendCount: "1", weekend1_start: "09:00", weekend1_end: "21:00" });
    const n = nextChange(p, local(27, "22:30"));
    expect(n?.mode).toBe("comfort");
    expect(n?.at.getDate()).toBe(28);
    expect(n?.at.getHours()).toBe(9);
  });

  it("skips a boundary between two slots of the same mode", () => {
    const p = prog({
      weekday1_start: "06:00",
      weekday1_end: "08:00",
      weekday2_start: "08:00",
      weekday2_end: "09:00",
    });
    const n = nextChange(p, tuesday("07:00"));
    expect(n?.at.getHours()).toBe(9);
  });

  it("gives the end of last night's slot when starting inside its spill-over", () => {
    const p = prog({ weekdayCount: "1", weekday1_start: "22:00", weekday1_end: "07:00" });
    const n = nextChange(p, tuesday("01:00"));
    expect(n).toMatchObject({ mode: "eco", minutes: 420 });
    expect(n?.at.getDate()).toBe(1);
    const sat = nextChange(
      prog({
        weekdayCount: "1",
        weekday1_start: "22:00",
        weekday1_end: "07:00",
        weekendCount: "0",
      }),
      local(28, "01:00"),
    );
    expect(sat?.at.getDate()).toBe(28);
    expect(sat?.at.getHours()).toBe(7);
  });

  it("is null when the programme never changes", () => {
    expect(nextChange(prog({ weekdayCount: "0", weekendCount: "0" }), tuesday("07:00"))).toBeNull();
  });
});
