import { existsSync, mkdtempDisposableSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, expect, test, vi } from "vite-plus/test";
import {
  analysisCiting,
  answered,
  completed,
  installClaude,
  installCodex,
} from "@friction/analysis/testing";
import { run } from "./cli.ts";
import { harbor } from "./harbor.ts";
import { harborComparison } from "./comparison.ts";

afterEach(() => vi.unstubAllEnvs());

const command = {
  type: "item.completed",
  item: { type: "command_execution", command: "cat records.json" },
};
const events = [command, completed];

async function generate(args: string[], analysis: object) {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  const codex = installCodex(dir.path, {
    result: JSON.stringify(analysis),
    events: events.map((event) => JSON.stringify(event)).join("\n"),
  });

  const report = await run(args, dir.path);

  const read = (file: string) => readFileSync(join(dirname(report), file), "utf8");
  const savedAnalysis: unknown = JSON.parse(read("analysis.json"));
  const trace: unknown = JSON.parse(read("trace.json"));
  return { invocation: codex.invocation(), html: read("report.html"), savedAnalysis, trace };
}

const draftRequested = analysisCiting("TASK", "A draft was requested.");
const estimatesShown = analysisCiting(
  "C.R1.L12-13",
  "Issue summaries include remaining estimates.",
);

test("a generated Analysis is saved as returned and shown in the report", async () => {
  const { savedAnalysis, html } = await generate(["--codex"], draftRequested);

  expect(savedAnalysis).toEqual(draftRequested);
  expect(html).toContain("A draft was requested.");
  expect(html).toContain("Codex CLI");
});

test("the trace keeps the prompt, the duration and every event", async () => {
  const { invocation, trace } = await generate(["--codex"], draftRequested);

  expect(trace).toMatchObject({
    draft: { prompt: invocation.prompt, events },
    verification: { events },
  });
  expect(trace).toHaveProperty("elapsedMs", expect.any(Number));
});

test("the analyst receives the Baseline Records with the Goal and a guide to them", async () => {
  const { invocation } = await generate(["--codex"], draftRequested);

  expect(invocation).toHaveProperty("records", harbor.records);
  expect(invocation.prompt).toContain(harbor.goal);
  expect(invocation.prompt).toContain(harbor.recordGuide);
});

test("the prompt never points the analyst to Evidence from the saved Analysis", async () => {
  const { invocation } = await generate(["--codex"], draftRequested);

  expect(invocation.prompt).not.toContain("R4.REF");
});

test("a failed Analysis publishes no report", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  installCodex(dir.path, { exitCode: 1 });
  const reports = join(dir.path, "reports");

  await expect(run(["--codex"], reports)).rejects.toThrow("Codex analysis failed");
  expect(existsSync(reports)).toBe(false);
});

test("compare gives the analyst both Investigations, the Goal and the intended effect", async () => {
  const { invocation } = await generate(["compare", "--codex"], estimatesShown);

  expect(invocation).toHaveProperty("records", harborComparison.records);
  expect(invocation.prompt).toContain(harbor.goal);
  expect(invocation.prompt).toContain(harborComparison.comparison.intent);
});

test("compare asks the analyst to weigh the work of each Run without pairing Runs", async () => {
  const { invocation } = await generate(["compare", "--codex"], estimatesShown);

  expect(invocation.prompt).toContain("not paired");
  expect(invocation.prompt).toContain("distinct issues");
});

test("compare never hints at what the saved Comparison found", async () => {
  const { invocation } = await generate(["compare", "--codex"], estimatesShown);

  expect(invocation.prompt).not.toMatch(/PLT-43|142|B\.R5|C\.R4/);
});

test("a generated Comparison shows the Change, its intended effect and the cited response", async () => {
  const { html } = await generate(["compare", "--codex"], estimatesShown);

  expect(html).toContain(harborComparison.comparison.change);
  expect(html).toContain(harborComparison.comparison.intent);
  expect(html).toContain("remainingEstimate");
  expect(html).toContain("Codex CLI");
});

test.each([
  { args: ["--claude"], input: harbor, analysis: draftRequested },
  { args: ["compare", "--claude"], input: harborComparison, analysis: estimatesShown },
])("Claude Code can analyze instead with $args", async ({ args, input, analysis }) => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyst-test-"));
  using claude = installClaude({ events: [answered(analysis)] });

  const html = readFileSync(await run(args, dir.path), "utf8");

  expect(claude.invocation().records).toEqual(input.records);
  expect(html).toContain("Claude Code");
  expect(html).not.toContain("Codex CLI");
});
