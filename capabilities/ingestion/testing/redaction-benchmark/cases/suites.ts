import type { Scenario } from "./cases.ts";
import { exercised, extended } from "./exercised.ts";
import { holdout } from "./holdout.ts";
import { curated } from "./curated.ts";
import { generate, seed } from "./generate.ts";
import { markup, providers, punctuation } from "./providers.ts";

export const contextualSuites = [
  { name: "Curated", cases: curated },
  { name: `Generated (seed ${seed})`, cases: generate(seed) },
];

export const providerSuites = [
  { name: "Provider probes", cases: providers },
  { name: "Provider punctuation", cases: punctuation },
  { name: "Provider markup", cases: markup },
];

export const exercisedSuites = [
  { name: "Previously exercised", cases: exercised },
  { name: "Previously exercised (extended)", cases: extended },
];

export const holdoutSuites = [{ name: "Holdout", cases: holdout }];

export function inputsFor(cases: Scenario[]) {
  return cases.map(({ units }) => units.map(({ kind, input }) => ({ kind, input })));
}
