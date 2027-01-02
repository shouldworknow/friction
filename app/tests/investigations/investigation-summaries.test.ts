import { randomUUID } from "node:crypto";
import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { developer } from "@friction/access/testing";
import { installCodex } from "@friction/analysis/testing";
import { listInvestigations, readInvestigation, startComparison } from "@friction/investigations";
import { type InvestigationId, summaryOf } from "@friction/investigations/core";
import type { SourceId } from "@friction/sources/core";
import { afterEach, assert, beforeAll, expect, test, vi } from "vite-plus/test";
import { investigated } from "../../testing/analyses.ts";
import { answer, openDatabase, request, session } from "../../testing/sources.ts";

let database: Awaited<ReturnType<typeof openDatabase>>;

beforeAll(async () => {
  database = await openDatabase();

  return () => database[Symbol.asyncDispose]();
}, 30_000);
afterEach(() => {
  vi.unstubAllEnvs();
});

const finding = {
  title: "Agents guess at free dates",
  summary: "An agent guessed.",
  whatHappened: [],
  exceptions: [],
  whyItMatters: "Each guess costs a call.",
  whatMightHelp: null,
};

/** A question with two Findings about three Sources, and three Sources from after a Change. */
async function openWorkspace() {
  const workspace = await database.createWorkspace();
  const importThree = async () => {
    const ids: SourceId[] = [];
    for (const externalId of [randomUUID(), randomUUID(), randomUUID()]) {
      const imported = await workspace.importSession({ ...session(request, answer), externalId });
      ids.push(imported.source.id);
    }
    return ids;
  };
  const before = await importThree();
  const cited = { statement: "It guessed.", evidence: [`${before[0]}.R2`] };
  const findings = [
    { ...finding, whatHappened: [cited] },
    { ...finding, title: "Agents plan twice", whatHappened: [cited] },
  ];
  const question = await database.run(investigated(workspace.id, { findings }));
  return { developer: developer.in(workspace.id), question, before, after: await importThree() };
}
type Opened = Awaited<ReturnType<typeof openWorkspace>>;

/** The Sources of one side, of which the first `showing` show what a difference counts. */
const met = (side: readonly SourceId[], showing: number) =>
  side.map((source, index) => ({
    source,
    shown: index < showing,
    note: "It planned",
    evidence: [`${source}.R2`],
  }));

const difference = (effect: string, { before, after }: Opened, shown: [number, number]) => ({
  effect,
  title: "How many agents guess",
  summary: "Some guessed.",
  situation: "When dates overlapped",
  sources: [...met(before, shown[0]), ...met(after, shown[1])],
  whatHappened: [{ statement: "It guessed.", evidence: [`${before[0]}.R2`] }],
  wasItTheChange: { explanation: "Probably.", evidence: [`${after[0]}.R2`] },
});

const readInFull = ({ developer: reader }: Opened, id: InvestigationId) =>
  database.run(readInvestigation(reader, id));

/** Checks a Change with a stand-in for Codex that answers with this result, and waits for its end. */
async function compared(opened: Opened, result: object) {
  using dir = mkdtempDisposableSync(`${tmpdir()}/friction-codex-`);
  installCodex(dir.path, { result: JSON.stringify(result) });
  const id = await database.run(
    startComparison(opened.developer, {
      finding: { investigation: opened.question.id, number: 1 },
      after: opened.after,
      change: "The error names the next free day.",
      analyst: "codex",
      agentHome: undefined,
      hidden: [],
    }),
  );
  await vi.waitFor(
    async () => expect(await readInFull(opened, id)).not.toHaveProperty("progress", "underWay"),
    5000,
  );
  return id;
}

test("a list counts what each Investigation holds as its summary does", async () => {
  const opened = await openWorkspace();
  const improvement = difference("improvement", opened, [3, 1]);
  const regression = difference("regression", opened, [0, 2]);
  const unchanged = difference("unchanged", opened, [2, 2]);
  const unclear = {
    ...difference("unclear", opened, [1, 1]),
    whatWouldSettleIt: "Plan another cycle.",
  };

  await compared(opened, { finding: improvement, others: [regression, improvement, regression] });
  await compared(opened, { finding: unchanged, others: [regression] });
  await compared(opened, { finding: unclear, others: [] });
  await compared(opened, { finding: "not a difference" });
  const listed = await database.run(listInvestigations(opened.developer));

  const none = { improvements: 0, regressions: 0, unchanged: false, unclear: false };
  expect(listed).toMatchObject([
    { kind: "comparison", progress: "failed", ...none },
    { kind: "comparison", progress: "finished", ...none, unclear: true },
    { kind: "comparison", progress: "finished", ...none, unchanged: true, regressions: 1 },
    { kind: "comparison", progress: "finished", ...none, improvements: 2, regressions: 2 },
    { kind: "question", progress: "finished", sources: 3, findings: 2 },
  ]);
  for (const summary of listed) {
    const investigation = await readInFull(opened, summary.id);
    assert(investigation);
    expect(summaryOf(investigation)).toEqual(summary);
  }
}, 30_000);
