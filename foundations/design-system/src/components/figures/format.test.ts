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

  test("leaves out seconds past an hour, where they no longer help", () => {
    expect(formatDuration(3_661_000).text).toBe("1 h 1 min");
  });

  test("rounds to the precision it shows", () => {
    expect(formatDuration(4249).text).toBe("4.2 s");
    expect(formatDuration(59_600).text).toBe("1 min");
  });

  test("refuses a negative or unknown length", () => {
    expect(() => formatDuration(-1)).toThrow(RangeError);
    expect(() => formatDuration(Number.NaN)).toThrow(RangeError);
  });
});

describe("formatCount", () => {
  test.each([
    [0, "0 Runs"],
    [1, "1 Run"],
    [5, "5 Runs"],
    [1234, "1,234 Runs"],
  ])("%i reads as %s", (count, text) => {
    expect(formatCount(count, "Run")).toBe(text);
  });

  test("takes an irregular plural", () => {
    expect(formatCount(2, "Evidence", "Evidence")).toBe("2 Evidence");
    expect(formatCount(3, "Step summary", "Step summaries")).toBe("3 Step summaries");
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
    [90, "1 minute ago"],
    [45 * 60, "45 minutes ago"],
    [3 * 3600, "3 hours ago"],
    [26 * 3600, "yesterday"],
    [5 * 86_400, "5 days ago"],
  ])("%i seconds before reads as %s", (seconds, text) => {
    expect(formatRelative(before(seconds), now)).toBe(text);
  });

  test("says when something is still to come", () => {
    expect(formatRelative(new Date(now.getTime() + 2 * 3600 * 1000), now)).toBe("in 2 hours");
  });

  test("gives a date past a few weeks, where relative times blur", () => {
    expect(formatRelative(before(40 * 86_400), now, "UTC")).toBe("25 Nov 2026");
  });
});
