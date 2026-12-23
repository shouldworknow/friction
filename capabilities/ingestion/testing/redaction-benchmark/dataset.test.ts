import { test, expect } from "vite-plus/test";
import { providers, punctuation } from "./providers.ts";
import { curated } from "./curated.ts";
import { generate, seed } from "./generate.ts";
import { holdout } from "./holdout.ts";
import { validate } from "./inspect.ts";

test("cases have distinct IDs, isolated holdout families and unambiguous expectations", () => {
  const visible = [...curated, ...generate(seed), ...providers, ...punctuation];
  const families = new Set(visible.map((s) => s.family));
  expect(holdout.length).toBeGreaterThan(0);
  expect(holdout.some((s) => families.has(s.family))).toBe(false);
  const all = [...visible, ...holdout];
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
