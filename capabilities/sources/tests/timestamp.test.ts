import { expect, test } from "vite-plus/test";
import { parseTimestamp } from "../core/timestamp.ts";

test.for([
  { value: "2026-01-01T00:00:00Z", utc: "2026-01-01T00:00:00.000Z" },
  { value: "2026-01-01T00:00:00.5Z", utc: "2026-01-01T00:00:00.500Z" },
  { value: "2026-01-01T01:30:00.080+02:00", utc: "2025-12-31T23:30:00.080Z" },
  { value: "2028-02-29T00:00:00Z", utc: "2028-02-29T00:00:00.000Z" },
])("$value becomes $utc", ({ value, utc }) => {
  expect(parseTimestamp(value)).toBe(utc);
});

test.for([
  { problem: "no date", value: "yesterday" },
  { problem: "no time zone", value: "2026-01-01T00:00:00" },
  { problem: "no seconds", value: "2026-01-01T00:00Z" },
  { problem: "more than three fractional digits", value: "2026-01-01T00:00:00.0001Z" },
  { problem: "an impossible month", value: "2026-13-01T00:00:00Z" },
  { problem: "an impossible day", value: "2026-02-30T00:00:00Z" },
  { problem: "a UTC year after 9999", value: "9999-12-31T23:59:59-05:00" },
  { problem: "a UTC year before 0000", value: "0000-01-01T00:00:00+05:00" },
])("a timestamp with $problem is refused", ({ value }) => {
  expect(parseTimestamp(value)).toBeUndefined();
});
