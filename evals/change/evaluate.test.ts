import { mkdtempDisposableSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { answered, installClaude } from "@friction/analysis/testing";
import { afterEach, assert, expect, test, vi } from "vite-plus/test";
import { cases, prepare } from "./cases.ts";
import { evaluate } from "./evaluate.ts";

afterEach(() => vi.unstubAllEnvs());

function known(id: string) {
  const example = cases.find((each) => each.id === id);
  assert.isDefined(example);
  const { sessions, situations } = prepare(example);
  const seen = `${sessions.after[0]?.id}.R3`;
  const met = [...situations].filter(([, situation]) => situation !== undefined);
  const finding = {
    effect: example.expected.finding,
    title: "Fewer agents guess",
    summary: "One of four guessed.",
    situation: "When dates overlapped",
    sources: met.map(([source, situation]) => ({
      source,
      shown: situation === "shown",
      note: "Asked for taken dates",
      evidence: [`${source}.R3`],
    })),
    whatHappened: [{ statement: "The error named a free day.", evidence: [seen] }],
    wasItTheChange: { explanation: "Probably.", evidence: [seen] },
  };
  return { sessions, finding, answer: { finding, others: [] as object[] } };
}

async function score(id: string, answer: object) {
  using output = mkdtempDisposableSync(join(tmpdir(), "change-"));
  using claude = installClaude({ events: [answered(answer)] });
  const { dir, trials } = await evaluate(["claude", "1", id], output.path);
  const saved: unknown = JSON.parse(readFileSync(join(dir, `${id}-1.json`), "utf8"));
  return { saved, found: trials.map(({ departures }) => departures), claude: claude.invocation() };
}

test("an answer that matches what is known has nothing to explain", async () => {
  const { answer, sessions } = known("improved");

  const { found, saved, claude } = await score("improved", answer);

  expect(found).toEqual([[]]);
  expect(saved).toMatchObject({ comparison: answer });
  expect(claude.files.toSorted()).toEqual(["change.json", "records.json"]);
  expect(claude.records).toHaveProperty([`${sessions.after[0]?.id}.R1`, "kind"], "request");
  // The analyst must work out the answer.
  expect(claude.prompt).not.toContain("improved");
});

test("a wrong effect, a missed session and a surplus difference are each named", async () => {
  const { finding, sessions } = known("improved");
  const [, ...sources] = finding.sources;
  const answer = {
    finding: { ...finding, effect: "regression", sources },
    others: [{ ...finding, title: "Fewer calls" }],
  };

  expect((await score("improved", answer)).found).toEqual([
    [
      "Called the Finding regression, not improvement",
      `Judged ${sessions.before[0]?.id} not there, not shown`,
      "Added another improvement: Fewer calls",
    ],
  ]);
});

test("a side effect that goes unmentioned is named", async () => {
  expect((await score("side-effect", known("side-effect").answer)).found).toEqual([
    ["Missed another regression"],
  ]);
});

test("an answer that breaks the rules of a Comparison counts as none", async () => {
  expect((await score("improved", {})).found).toEqual([["No answer: AnalysisRejected"]]);
});

test.for([[], ["gemini", "1"], ["claude", "6"], ["claude", "1", "unknown"]])(
  "explains the usage for %j",
  async (args) => {
    await expect(evaluate(args, tmpdir())).rejects.toThrow(/^Usage: /);
  },
);
