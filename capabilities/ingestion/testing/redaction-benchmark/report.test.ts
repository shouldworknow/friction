import { beforeAll, expect, test } from "vite-plus/test";
import { prepareScanner } from "../../testing.ts";
import { basic, wrapped } from "./cases/cases.ts";
import { run } from "./cli.ts";
import { report } from "./report.ts";

const noDetections = { possible: [], metadata: [] };
const unchanged = basic.units.map(({ input }) => ({ output: input, detection: noDetections }));

test("a report without failures passes", () => {
  expect(report([basic], [unchanged]).status).toBe("PASS");
});

test("a failure names its case without quoting the output", () => {
  const leaked = wrapped.units.map(({ input }) => ({ output: input, detection: noDetections }));

  const { status, lines } = report([wrapped], [leaked]);

  expect(status).toBe("FAIL");
  expect(lines).toContain("  wrapped-bearer / unit 1, check 1: credentials");
  expect(lines.join("\n")).not.toContain("DEMO_HEAD");
});

test("a credential from one case can't appear in the metadata of another", () => {
  const hidden = [{ output: "Request failed. Retry after 30s", detection: noDetections }];
  const quoting = unchanged.map(({ output }) => ({
    output,
    detection: { possible: [], metadata: ["DEMO_HEAD"] },
  }));

  const { status, lines } = report([wrapped, basic], [hidden, quoting]);

  expect(status).toBe("FAIL");
  expect(lines).toContain("  plan-basic / unit 1: metadata");
});

test("every case needs results", () => {
  expect(() => report([basic], [])).toThrow("Missing or extra cases");
});

test.for([
  { missing: "detection", detection: undefined },
  { missing: "possible credentials", detection: { metadata: [] } },
  { missing: "metadata", detection: { possible: [] } },
])("results without $missing are refused, not counted as clean", ({ detection }) => {
  const incomplete = unchanged.map(({ output }) => ({ output, detection }));

  // @ts-expect-error A scanner can break its declared contract at runtime.
  expect(() => report([basic], [incomplete])).toThrow(/^Incomplete detection$/);
});

test.for([
  { args: ["--providers", "--holdout"] },
  { args: ["--exercised", "--holdout"] },
  { args: ["--exercised", "--providers"] },
])("only one suite can be selected ($args)", async ({ args }) => {
  await expect(run(args)).rejects.toThrow("Select only one suite");
});

test("an option for another scanner is refused", async () => {
  await expect(run(["--candidate", "unused"])).rejects.toThrow(/unknown/i);
});

const suiteNames = /^(.+) \/ Friction v/gm;

async function runSuites(...args: string[]) {
  const { output, exitCode } = await run([...args, "--check"]);
  return { output, exitCode, suites: Array.from(output.matchAll(suiteNames), ([, name]) => name) };
}

beforeAll(prepareScanner, 90_000);

// Each of these opens the scanner again, which takes seconds.
const timeout = 30_000;

test("the contextual suites run by default and pass", { timeout }, async () => {
  const { output, suites, exitCode } = await runSuites();

  expect(suites).toEqual(["Curated", "Generated (seed 702)"]);
  expect(output.match(/hard checks PASS/g)).toHaveLength(2);
  expect(output).toContain("join-team possible credential locations: 2");
  expect(exitCode).toBe(0);
});

test("the provider suites run on their own and pass", { timeout }, async () => {
  const { output, suites, exitCode } = await runSuites("--providers");

  expect(suites).toEqual(["Provider probes", "Provider punctuation", "Provider markup"]);
  expect(output.match(/hard checks PASS/g)).toHaveLength(3);
  expect(exitCode).toBe(0);
});

test(
  "the previously exercised cases run on their own, unchanged, and pass",
  { timeout },
  async () => {
    const { output, suites, exitCode } = await runSuites("--exercised");

    expect(suites).toEqual(["Previously exercised", "Previously exercised (extended)"]);
    expect(output).toContain("7 cases, revision 4c4baba06b06, hard checks PASS");
    expect(output).toContain("6 cases, revision 97fc108c018d, hard checks PASS");
    expect(exitCode).toBe(0);
  },
);
