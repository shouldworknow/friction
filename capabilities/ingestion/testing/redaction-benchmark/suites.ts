import type { Scenario } from "./cases.ts";
import { curated } from "./curated.ts";
import { generate, seed } from "./generate.ts";
import { providers, punctuation } from "./providers.ts";

export const contextualSuites = [
  { name: "Curated", cases: curated },
  { name: "Generated (seed " + seed + ")", cases: generate(seed) },
];

export const providerSuites = [
  { name: "Provider probes", cases: providers },
  { name: "Provider punctuation", cases: punctuation },
];

export function inputsFor(cases: Scenario[]) {
  return cases.map((s) => s.units.map(({ kind, input }) => ({ kind, input })));
}
