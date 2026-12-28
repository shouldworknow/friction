import { assert, beforeAll, describe, expect, test } from "vite-plus/test";
import { scanSessions } from "./scan.ts";
import { score, sensitiveTargets, type Result } from "./evaluate.ts";
import { contextualSuites, providerSuites, inputsFor } from "./cases/suites.ts";

describe.each([...contextualSuites, ...providerSuites])("$name", ({ cases }) => {
  const sensitive = sensitiveTargets(cases);
  let results: Result[][];

  // Share scanner startup across cases, but redact each session independently.
  beforeAll(async () => {
    const batch = await scanSessions(inputsFor(cases));
    if (batch.results.length !== cases.length) throw new Error("Missing or extra cases");
    results = batch.results;
  }, 90_000);

  test.each(cases.map(({ id }, index) => ({ id, index })))("$id", ({ index }) => {
    const scenario = cases[index];
    const session = results[index];
    assert.isDefined(scenario);
    assert.isDefined(session);
    const result = score(scenario, session, sensitive);
    expect(result.metadata.total).toBe(scenario.units.length);
    expect(result.failures).toEqual([]);
  });
});
