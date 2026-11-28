import { describe, expect, it } from "vitest";
import { overlaps, parseProgramme, type Slot } from "./programme.js";
import { baseParams } from "./testing/ctx.testing.js";

function slot(start: number, end: number, index = 1): Slot {
  return { profile: "weekday", index, start, end, crosses: end < start, mode: "comfort" };
}

describe("parseProgramme", () => {
  it("reads the slots up to the count and ignores those above it", () => {
    const { programme, errors } = parseProgramme(
      baseParams({
        weekday3_start: "10:00",
        weekday3_end: "11:00",
        weekday4_start: "12:00",
        weekday4_end: "13:00",
      }),
    );
    expect(errors).toEqual([]);
    expect(programme.weekday.map((s) => [s.index, s.start, s.end])).toEqual([
      [1, 390, 510],
      [2, 1080, 1320],
    ]);
  });

  it("refuses an active slot without an end", () => {
    const { errors } = parseProgramme(baseParams({ weekday2_end: "" }));
    expect(errors).toEqual(["Weekday slot 2: a start and an end time (HH:MM) are required"]);
  });

  it("refuses a slot starting and ending at the same time", () => {
    const { errors } = parseProgramme(baseParams({ weekday1_end: "06:30" }));
    expect(errors[0]).toMatch(/Weekday slot 1: the start and the end are the same time/);
  });

  it("refuses overlapping slots of one profile", () => {
    const { errors } = parseProgramme(
      baseParams({
        weekday1_start: "06:00",
        weekday1_end: "09:00",
        weekday2_start: "08:00",
        weekday2_end: "10:00",
      }),
    );
    expect(errors).toEqual(["Weekday slots 1 and 2 overlap"]);
  });

  it("refuses a slot overlapping the tail of a midnight-crossing slot", () => {
    const { errors } = parseProgramme(
      baseParams({
        weekday1_start: "22:00",
        weekday1_end: "07:00",
        weekday2_start: "06:00",
        weekday2_end: "08:00",
      }),
    );
    expect(errors).toEqual(["Weekday slots 1 and 2 overlap"]);
  });

  it("accepts a weekday crossing slot next to a weekend slot", () => {
    const { errors } = parseProgramme(
      baseParams({
        weekdayCount: "1",
        weekday1_start: "22:00",
        weekday1_end: "07:00",
        weekendCount: "1",
        weekend1_start: "06:00",
        weekend1_end: "08:00",
      }),
    );
    expect(errors).toEqual([]);
  });

  it("uses the weekday slots at the weekend with `same`", () => {
    const { programme } = parseProgramme(baseParams());
    expect(programme.weekend).toBe(programme.weekday);
  });

  it("reads the weekend's own slots with a count", () => {
    const { programme } = parseProgramme(
      baseParams({
        weekendCount: "1",
        weekend1_start: "08:00",
        weekend1_end: "22:00",
        weekend1_mode: "comfort_minus_1",
      }),
    );
    expect(programme.weekend).toHaveLength(1);
    expect(programme.weekend[0]).toMatchObject({
      profile: "weekend",
      start: 480,
      mode: "comfort_minus_1",
    });
  });

  it("refuses an unknown mode and an unknown count", () => {
    const { errors } = parseProgramme(baseParams({ defaultMode: "turbo", weekdayCount: "7" }));
    expect(errors).toEqual(['Unknown default mode "turbo"', 'Invalid number of weekday slots "7"']);
  });

  it("accepts no slot at all", () => {
    const { programme, errors } = parseProgramme(
      baseParams({ weekdayCount: "0", weekendCount: "0" }),
    );
    expect(errors).toEqual([]);
    expect(programme.weekday).toEqual([]);
  });

  it("marks a slot ending at midnight as crossing", () => {
    const { programme } = parseProgramme(
      baseParams({ weekdayCount: "1", weekday1_start: "22:00", weekday1_end: "00:00" }),
    );
    expect(programme.weekday[0]).toMatchObject({ crosses: true, end: 0 });
  });
});

describe("overlaps", () => {
  it("does not count touching slots as overlapping", () => {
    expect(overlaps(slot(390, 510), slot(510, 600, 2))).toBe(false);
  });
});
