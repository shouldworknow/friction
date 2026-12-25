import { Struct } from "effect";
import { hash } from "node:crypto";
import type { Scenario } from "./cases/cases.ts";
import { score, sensitiveTargets, type Result } from "./evaluate.ts";

const labels = {
  credentials: "Credential leaks (including possible credentials)",
  relocated: "Units with sensitive values from elsewhere",
  metadata: "Units with sensitive detection metadata",
  structure: "Structural violations",
  personal: "Personal values exposed",
  preservation: "Preservation failures",
  missed: "Missed possible credential locations",
  unnecessary: "Unexpected possible credential locations",
};

const hardChecks = ["credentials", "relocated", "structure", "metadata"] as const;

export function report(cases: Scenario[], batch: readonly (readonly Result[])[]) {
  if (batch.length !== cases.length) throw new Error("Missing or extra cases");
  const sensitive = sensitiveTargets(cases);
  const scored = cases.map((scenario, index) => {
    const results = batch[index];
    if (!results) throw new Error("Missing case");
    return { ...scenario, score: score(scenario, results, sensitive) };
  });

  function total(metric: keyof typeof labels) {
    const tallies = scored.map((scenario) => scenario.score[metric]);
    return {
      failed: tallies.reduce((sum, { failed }) => sum + failed, 0),
      count: tallies.reduce((sum, tally) => sum + tally.total, 0),
    };
  }

  const status = hardChecks.some((metric) => total(metric).failed > 0) ? "FAIL" : "PASS";
  const revision = hash("sha256", JSON.stringify(cases)).slice(0, 12);
  const totals = Struct.keys(labels).map((metric) => {
    const { failed, count } = total(metric);
    return `${labels[metric]}: ${failed}/${count}`;
  });
  const sessions = scored
    .filter(({ level }) => level === "session")
    .map(
      ({ id, score: { unnecessary } }) =>
        `  ${id} possible credential locations: ${unnecessary.total}`,
    );
  const failures = scored.flatMap(({ id, score: { failures: failed } }) =>
    failed.map((failure) => `  ${id} / ${failure}`),
  );
  return {
    status,
    lines: [
      `${cases.length} cases, revision ${revision}, hard checks ${status}`,
      ...totals,
      ...sessions,
      ...failures,
    ],
  };
}
