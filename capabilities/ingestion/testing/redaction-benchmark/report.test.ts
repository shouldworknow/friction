import { beforeAll, test, expect } from "vite-plus/test";
import { basic, wrapped } from "./cases.ts";
import { report } from "./report.ts";
import { run } from "./cli.ts";
import { prepareScanner } from "../../testing.ts";

beforeAll(prepareScanner, 90_000);

test("reports each failure without disclosing output and treats unsupported checks as inconclusive", () => {
  const poor = report([wrapped], [wrapped.units.map((unit) => ({ output: unit.input }))]);
  expect(poor.status).toBe("FAIL");
  expect(poor.lines.join("\n")).toContain("wrapped-bearer");
  expect(poor.lines.join("\n")).not.toContain("DEMO_HEAD");
  const clean = basic.units.map((u) => ({ output: u.input }));
  expect(report([basic], [clean]).status).toBe("INCOMPLETE");
  expect(report([basic], [clean.map((r) => ({ ...r, detection: { possible: [] } }))]).status).toBe(
    "PASS",
  );
  expect(() => report([basic], [])).toThrow("Missing");
});

test("checks the session redactor on just the contextual suites by default", async () => {
  const result = await run(["--check"]);
  expect(result.output).toContain("Curated");
  expect(result.output).toContain("Generated");
  expect(result.output).not.toContain("Previously exercised");
  expect(result.output).not.toContain("Holdout");
  expect(result.output).not.toContain("Provider probes");
  expect(result.output.match(/hard checks PASS/g)).toHaveLength(2);
  expect(result.exitCode).toBe(0);
  await expect(run(["--unknown"])).rejects.toThrow(/unknown/i);
});

test("a credential copied into a different case also fails hard checks", () => {
  const hidden = wrapped.units.map(() => ({
    output: "Request failed. Retry after 30s",
    detection: { possible: [] },
  }));
  const copied = basic.units.map((u) => ({
    output: u.input,
    detection: { possible: [], metadata: ["DEMO_HEAD"] },
  }));
  const result = report([wrapped, basic], [hidden, copied]);
  expect(result.status).toBe("FAIL");
  expect(result.lines.join("\n")).toContain("plan-basic / unit 1: metadata");
});

test("provider probes can be evaluated separately without selecting the holdout", async () => {
  const probes = await run(["--providers", "--check"]);
  expect(probes.exitCode).toBe(0);
  expect(probes.output.match(/hard checks PASS/g)).toHaveLength(2);
  expect(probes.output).toContain("Provider probes");
  expect(probes.output).toContain("Provider punctuation");
  expect(probes.output).not.toContain("Curated");
  expect(probes.output).not.toContain("Holdout");
  await expect(run(["--providers", "--holdout"])).rejects.toThrow("one suite");
});

test("rejects external scanner adapters", async () => {
  await expect(run(["--candidate", "unused"])).rejects.toThrow(/unknown/i);
});

test("the previously exercised benchmark can run without the reserved cases", async () => {
  const result = await run(["--exercised", "--check"]);
  expect(result.output).toContain("Previously exercised");
  expect(result.output).toContain("7 cases, revision 4c4baba06b06, hard checks PASS");
  expect(result.output).toContain("6 cases, revision 97fc108c018d, hard checks PASS");
  expect(result.exitCode).toBe(0);
  expect(result.output).not.toContain("Holdout");
  expect(result.output).not.toContain("Curated");
  expect(result.output).not.toContain("Provider probes");
  await expect(run(["--exercised", "--holdout"])).rejects.toThrow("one suite");
  await expect(run(["--exercised", "--providers"])).rejects.toThrow("one suite");
});
