import { Struct } from "effect";
import { hash } from "node:crypto";
import type { Scenario } from "./cases.ts";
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

export function report(cases: Scenario[], batch: readonly (readonly Result[])[]) {
  if (batch.length !== cases.length) throw new Error("Missing or extra cases");
  const failures: string[] = [];
  const sessions: string[] = [];
  const sensitive = sensitiveTargets(cases);
  const scores = cases.map((scenario, i) => {
    const outputs = batch[i];
    if (!outputs) throw new Error("Missing case");
    const result = score(scenario, outputs, sensitive);
    for (const failure of result.failures) failures.push("  " + scenario.id + " / " + failure);
    if (scenario.level === "session")
      sessions.push(
        "  " +
          scenario.id +
          " possible credential locations: " +
          (result.sessionPossible ?? "unsupported"),
      );
    return result;
  });
  function total(metric: keyof typeof labels) {
    const failed = scores.reduce((n, s) => n + s[metric].failed, 0);
    const count = scores.reduce((n, s) => n + s[metric].total, 0);
    return { failed, count };
  }
  const supported = total("metadata").count === total("structure").count;
  const violations =
    total("credentials").failed +
    total("relocated").failed +
    total("structure").failed +
    total("metadata").failed;
  const status = violations ? "FAIL" : supported ? "PASS" : "INCOMPLETE";
  const revision = hash("sha256", JSON.stringify(cases)).slice(0, 12);
  const lines = [cases.length + " cases, revision " + revision + ", hard checks " + status];
  for (const metric of Struct.keys(labels)) {
    const { failed, count } = total(metric);
    const unavailable = !supported && (metric === "metadata" || metric === "unnecessary");
    lines.push(labels[metric] + ": " + (unavailable ? "unsupported" : failed + "/" + count));
  }
  if (!supported)
    lines.push("Detection unsupported. Expected possible credentials count as missed.");
  return { status, lines: [...lines, ...sessions, ...failures] };
}
