import { describe, expect, test } from "vite-plus/test";

import { firstMatch } from "./match.ts";

describe("firstMatch", () => {
  test.each([
    ["plan", "Agents plan against an end date", [7, 11]],
    ["PLAN", "Plan a release", [0, 4]],
    ["cafe", "Café checkout fails", [0, 4]],
    ["naive", "A naïve retry", [2, 7]],
    ["sign in", "Sign-in loops", [0, 7]],
    ["  plan ", "Agents plan", [7, 11]],
  ])("%j is found in %j", (query, text, at) => {
    expect(firstMatch(text, query)).toEqual(at);
  });

  test.each([
    ["", "Plan"],
    ["   ", "Plan"],
    ["planned", "Plan"],
    ["capacity", "Copy link"],
  ])("%j isn't found in %j", (query, text) => {
    expect(firstMatch(text, query)).toBeNull();
  });
});
