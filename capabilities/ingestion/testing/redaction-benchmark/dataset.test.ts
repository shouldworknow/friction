import { test, expect } from "vite-plus/test";
import { providers, punctuation } from "./providers.ts";
import { curated } from "./curated.ts";
import { generate, seed } from "./generate.ts";
import { exercised, extended } from "./exercised.ts";
import { holdout } from "./holdout.ts";
import { validate } from "./inspect.ts";

test("cases have distinct IDs, isolated holdout families and unambiguous expectations", () => {
  const visible = [...curated, ...generate(seed), ...providers, ...punctuation];
  const families = new Set(visible.map((s) => s.family));
  const previous = [...exercised, ...extended];
  expect(previous.some((s) => families.has(s.family))).toBe(false);
  for (const scenario of previous) families.add(scenario.family);
  expect(holdout.length).toBeGreaterThan(0);
  expect(holdout.some((s) => families.has(s.family))).toBe(false);
  const all = [...visible, ...previous, ...holdout];
  expect(new Set(all.map((s) => s.id)).size).toBe(all.length);
  for (const scenario of all) {
    expect(scenario.units.length).toBeGreaterThan(0);
    for (const unit of scenario.units) validate(unit);
  }
  expect(
    curated.filter((s) => ["interaction", "message"].includes(s.level)).length,
  ).toBeGreaterThan(curated.length / 2);
});

test("variations are reproducible and include clean examples", () => {
  const scenarios = generate(seed);
  expect(new Set(scenarios.map((s) => JSON.stringify(s.units.map((u) => u.input)))).size).toBe(
    scenarios.length,
  );
  expect(scenarios).toEqual(generate(seed));
  expect(scenarios).not.toEqual(generate(seed + 1));
  expect(
    scenarios.some((s) => s.units.every((u) => u.checks.every((t) => t.expect === "preserve"))),
  ).toBe(true);
  expect(
    scenarios.some((s) => s.units.some((u) => u.checks.some((t) => t.expect === "redact"))),
  ).toBe(true);
});

test("provider probes pair each synthetic credential with a clean reference", () => {
  const secrets = providers.filter((s) =>
    s.units.some((u) => u.checks.some((c) => c.expect === "redact")),
  );
  expect(secrets).toHaveLength(40);
  expect(providers).toHaveLength(80);
  expect(new Set(secrets.map((s) => s.family)).size).toBe(8);
});

test("each reserved family pairs sensitive and clean cases with required diagnostics", () => {
  const families = Map.groupBy(holdout, (scenario) => scenario.family);
  expect(families.size).toBeGreaterThan(1);
  for (const cases of families.values()) {
    const targets = cases.map((s) => s.units.flatMap((u) => u.checks));
    expect(targets.some((checks) => checks.some((t) => t.expect !== "preserve"))).toBe(true);
    expect(targets.some((checks) => checks.every((t) => t.expect === "preserve"))).toBe(true);
    for (const checks of targets) {
      const required = checks.filter((t) => t.required);
      expect(required.length).toBeGreaterThan(0);
      expect(required.every((t) => t.expect === "preserve")).toBe(true);
    }
  }
});
