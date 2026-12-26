import { expect, test } from "vite-plus/test";
import { moments } from "../../testing.ts";
import { count, outcome, since, sourceName } from "./words.ts";

test.for([
  [moments, 2, "2 of 3 MCP calls failed"],
  [moments.slice(3, 4), 0, "1 MCP call, none failed"],
  [moments.slice(0, 1), 0, "No MCP calls. Shell and file work isn’t imported."],
] as const)("%#: a timeline says how its calls went", ([shown, failed, words]) => {
  expect(outcome(shown)).toEqual({ failed, words });
});

test("large figures are easy to read", () => {
  expect(count(2940, "call")).toBe("2,940 calls");
});

test.for([
  ["2026-12-26T09:01:05Z", "+1:05"],
  ["2026-12-26T10:00:00.400Z", "+60:00"],
  // An agent's clock can go back.
  ["2026-12-26T08:59:59Z", "+0:00"],
  [null, undefined],
] as const)("something at %s happened %s after its request", ([at, expected]) => {
  expect(since("2026-12-26T09:00:00Z", at)).toBe(expected);
});

test("nothing says how long after a request whose time is unknown", () => {
  expect(since(null, "2026-12-26T09:00:00Z")).toBeUndefined();
});

test("a session that began without a request still has a name", () => {
  expect(sourceName({ title: null })).toBe("Session without a request");
});
