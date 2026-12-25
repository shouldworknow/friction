import { describe, expect, test } from "vite-plus/test";
import type { Scenario } from "./cases.ts";
import { curated } from "./curated.ts";
import { exercised, extended } from "./exercised.ts";
import { generate, seed } from "./generate.ts";
import { holdout } from "./holdout.ts";
import { validate } from "./inspect.ts";
import { providers, punctuation } from "./providers.ts";

const generated = generate(seed);
const regressions = [...curated, ...generated, ...providers, ...punctuation];
const previous = [...exercised, ...extended];
const all = [...regressions, ...previous, ...holdout];

const targetsOf = ({ units }: Scenario) => units.flatMap(({ checks }) => checks);
const isClean = (scenario: Scenario) =>
  targetsOf(scenario).every(({ expect: expected }) => expected === "preserve");
const isWhole = ({ level }: Scenario) => level === "interaction" || level === "message";

function inFamiliesOf(others: Scenario[], cases: Scenario[]) {
  const families = new Set(others.map(({ family }) => family));
  return cases.filter(({ family }) => families.has(family));
}

test("every case has its own ID", () => {
  expect(new Set(all.map(({ id }) => id)).size).toBe(all.length);
});

test.for(all)("$id has units with unambiguous targets", ({ units }) => {
  expect(units).not.toHaveLength(0);
  for (const unit of units) expect(() => validate(unit)).not.toThrow();
});

test("previously exercised families stay out of the regression suites", () => {
  expect(inFamiliesOf(regressions, previous)).toEqual([]);
});

test("reserved families stay out of every other suite", () => {
  expect(inFamiliesOf([...regressions, ...previous], holdout)).toEqual([]);
});

test("most curated cases are whole messages or interactions", () => {
  expect(curated.filter(isWhole).length).toBeGreaterThan(curated.length / 2);
});

describe("generated variations", () => {
  test("the same seed gives the same cases", () => {
    expect(generate(seed)).toEqual(generated);
  });

  test("another seed gives other cases", () => {
    expect(generate(seed + 1)).not.toEqual(generated);
  });

  test("no two cases have the same input", () => {
    const inputs = generated.map(({ units }) => JSON.stringify(units.map(({ input }) => input)));

    expect(new Set(inputs).size).toBe(generated.length);
  });

  test("half of the cases have nothing to mask", () => {
    expect(generated.filter(isClean)).toHaveLength(generated.length / 2);
  });
});

test("each provider's credentials are paired with as many harmless references", () => {
  const families = Map.groupBy(providers, ({ family }) => family);

  expect(families.size).toBe(8);
  for (const cases of families.values()) {
    expect(cases).toHaveLength(10);
    expect(cases.filter(isClean)).toHaveLength(5);
  }
});

const reserved = [...Map.groupBy(holdout, ({ family }) => family)].map(([family, cases]) => ({
  family,
  cases,
}));

test("more than one family is reserved", () => {
  expect(reserved.length).toBeGreaterThan(1);
});

test.for(reserved)("the reserved family $family pairs sensitive and clean cases", ({ cases }) => {
  expect(cases.some(isClean)).toBe(true);
  expect(cases.every(isClean)).toBe(false);
});

test.for(holdout)("the reserved case $id requires a diagnostic to be preserved", (scenario) => {
  const required = targetsOf(scenario).filter((target) => target.required);

  expect(required).not.toHaveLength(0);
  expect(required.every(({ expect: expected }) => expected === "preserve")).toBe(true);
});
