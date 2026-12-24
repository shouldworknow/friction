import { describe, expect, test } from "vite-plus/test";

import { formatCount, formatDuration, formatRelative, formatTime } from "./format.ts";

describe("formatDuration", () => {
  test.each([
    [0, "0 ms", "PT0S"],
    [850, "850 ms", "PT0.85S"],
    [4200, "4.2 s", "PT4.2S"],
    [42_000, "42 s", "PT42S"],
    [72_000, "1 min 12 s", "PT1M12S"],
    [600_000, "10 min", "PT10M"],
    [7_500_000, "2 h 5 min", "PT2H5M"],
    [7_200_000, "2 h", "PT2H"],
  ])("%i ms reads as %s", (milliseconds, text, iso) => {
    expect(formatDuration(milliseconds)).toEqual({ text, iso });
  });

  test("leaves out seconds past an hour, where they no longer help, but not for machines", () => {
    expect(formatDuration(3_661_000)).toEqual({ text: "1 h 1 min", iso: "PT1H1M1S" });
  });

  test("rounds to the precision it shows, and tells machines the exact length", () => {
    expect(formatDuration(4249)).toEqual({ text: "4.2 s", iso: "PT4.249S" });
    expect(formatDuration(59_600)).toEqual({ text: "1 min", iso: "PT59.6S" });
  });

  test("reads a negative length, as from clocks that disagree, as none", () => {
    expect(formatDuration(-3)).toEqual({ text: "0 ms", iso: "PT0S" });
  });

  test("refuses an unknown length", () => {
    expect(() => formatDuration(Number.NaN)).toThrow(RangeError);
    expect(() => formatDuration(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});

describe("formatCount", () => {
  test.each([
    [0, "0 runs"],
    [1, "1 run"],
    [5, "5 runs"],
    [1234, "1,234 runs"],
  ])("%i reads as %s", (count, text) => {
    expect(formatCount(count, "run", "runs")).toBe(text);
  });

  test("takes an irregular plural", () => {
    expect(formatCount(2, "evidence", "evidence")).toBe("2 evidence");
    expect(formatCount(3, "step summary", "step summaries")).toBe("3 step summaries");
  });
});

describe("formatTime", () => {
  const moment = new Date("2027-01-04T14:01:40Z");

  test.each([
    ["date", "4 Jan 2027"],
    ["time", "14:01"],
    ["dateTime", "4 Jan 2027, 14:01"],
    ["precise", "4 Jan 2027, 14:01:40"],
  ] as const)("shows a %s", (shows, text) => {
    expect(formatTime(moment, shows, "UTC")).toBe(text);
  });

  test("follows a time zone", () => {
    expect(formatTime(moment, "time", "Europe/Vilnius")).toBe("16:01");
  });
});

describe("formatRelative", () => {
  const now = new Date("2027-01-04T14:00:00Z");
  const before = (seconds: number) => new Date(now.getTime() - seconds * 1000);

  test.each([
    [10, "just now"],
    [50, "just now"],
    [60, "1 minute ago"],
    [90, "1 minute ago"],
    [45 * 60, "45 minutes ago"],
    [3 * 3600, "3 hours ago"],
    [26 * 3600, "yesterday"],
    [5 * 86_400, "5 days ago"],
  ])("%i seconds before reads as %s", (seconds, text) => {
    expect(formatRelative(before(seconds), now)).toBe(text);
  });

  test("counts days by the calendar, in the time zone", () => {
    const early = new Date("2027-01-04T01:00:00Z");
    expect(formatRelative(new Date("2027-01-02T23:00:00Z"), early, "UTC")).toBe("2 days ago");
    expect(formatRelative(new Date("2027-01-03T00:30:00Z"), early, "UTC")).toBe("yesterday");
    // Already 4 January in Vilnius, two hours ahead.
    const evening = new Date("2027-01-03T23:00:00Z");
    expect(formatRelative(new Date("2027-01-02T21:00:00Z"), evening, "Europe/Vilnius")).toBe(
      "2 days ago",
    );
  });

  test("says when something is still to come", () => {
    expect(formatRelative(new Date(now.getTime() + 2 * 3600 * 1000), now)).toBe("in 2 hours");
  });

  test("gives a date past a few weeks, where relative times blur", () => {
    expect(formatRelative(before(40 * 86_400), now, "UTC")).toBe("25 Nov 2026");
  });
});
