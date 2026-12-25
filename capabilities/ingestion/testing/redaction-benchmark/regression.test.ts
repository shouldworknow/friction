import { assert, beforeAll, describe, expect, test } from "vite-plus/test";
import { scanSessions } from "./scan.ts";
import { score, sensitiveTargets, type Result } from "./evaluate.ts";
import { contextualSuites, providerSuites, inputsFor } from "./cases/suites.ts";

// Kingfisher 1.1.3 masks npm tokens but reports them as possible credentials.
// 1.1.4 recognizes them. Remove this exception when upgrading.
const npmToken = /^npm-\d+(?:-period)?$/;

describe.each([...contextualSuites, ...providerSuites])("$name", ({ cases }) => {
  const sensitive = sensitiveTargets(cases);
  let results: Result[][];

  // Share scanner startup across cases, but redact each session independently.
  beforeAll(async () => {
    const batch = await scanSessions(inputsFor(cases));
    if (batch.results.length !== cases.length) throw new Error("Missing or extra cases");
    results = batch.results;
  }, 90_000);

  function scoreCase(index: number) {
    const scenario = cases[index];
    const session = results[index];
    assert.isDefined(scenario);
    assert.isDefined(session);
    const result = score(scenario, session, sensitive);
    expect(result.metadata.total).toBe(scenario.units.length);
    return result;
  }

  const indexed = cases.map(({ id }, index) => ({ id, index }));
  const npmTokens = indexed.filter(({ id }) => npmToken.test(id));
  const others = indexed.filter(({ id }) => !npmToken.test(id));

  test.each(others)("$id", ({ index }) => {
    expect(scoreCase(index).failures).toEqual([]);
  });

  test.each(npmTokens)("$id is masked", ({ index }) => {
    const { failures } = scoreCase(index);
    expect(failures.filter((failure) => !failure.endsWith(": unnecessary"))).toEqual([]);
  });

  test.fails.each(npmTokens)("$id is a known credential", ({ index }) => {
    expect(scoreCase(index).unnecessary.failed).toBe(0);
  });
});
