import { randomUUID } from "node:crypto";
import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { installCodex } from "@friction/analysis/testing";
import { assert, afterEach, beforeAll, expect, test, vi } from "vite-plus/test";
import { answer, lookup, lookupResult, request, session } from "../../testing/sources.ts";
import { openWebData } from "../../testing/web-data.ts";

let server: Awaited<ReturnType<typeof openWebData>>;

beforeAll(async () => {
  server = await openWebData();

  return () => server[Symbol.asyncDispose]();
}, 30_000);
afterEach(() => {
  vi.unstubAllEnvs();
});

const change = "The error names the next free day.";
const finding = {
  title: "Agents guess at free dates",
  summary: "Two agents guessed.",
  whatHappened: [],
  exceptions: [],
  whyItMatters: "Each guess costs a call.",
  whatMightHelp: "Say which day is free.",
};

const asking = (text: string) => ({
  ...session({ ...request, text }, lookup, lookupResult, answer),
  externalId: randomUUID(),
});

/** An Investigation of two Sources with one Finding, and a Source from after a Change. */
async function openWorkspace() {
  const workspace = await server.createWorkspace();
  const shows = asking("Plan the cycle");
  const showing = (await workspace.importSession(shows)).source.id;
  const other = (await workspace.importSession(asking("What is left?"))).source.id;
  const { id: investigation } = await server.investigated(workspace.id, {
    findings: [
      { ...finding, whatHappened: [{ statement: "It guessed.", evidence: [`${showing}.R3`] }] },
    ],
  });
  const later = (await workspace.importSession(asking("Plan the next one"))).source.id;
  const tried = { investigation, finding: 1, change, after: [later], analyst: "codex" as const };
  return { workspace, investigation, shows, showing, other, later, tried };
}
type Opened = Awaited<ReturnType<typeof openWorkspace>>;

const met = (source: string, shown: boolean) => ({
  source,
  shown,
  note: shown ? "Guessed twice" : "Used the free day",
  evidence: [`${source}.R3`],
});
const improvementIn = ({ showing, later }: Opened) => ({
  effect: "improvement",
  title: "Fewer agents guess",
  summary: "None guessed, down from one.",
  situation: "When dates overlapped",
  sources: [met(showing, true), met(later, false)],
  whatHappened: [
    { statement: "One used the free day.", evidence: [`${later}.R3`, `${showing}.R3`] },
  ],
  wasItTheChange: { explanation: "Probably.", evidence: [`${later}.R3`] },
});

/** Starts it with a stand-in for Codex that answers with these differences, and waits for its end. */
async function compared({ workspace, tried }: Pick<Opened, "workspace" | "tried">, result: object) {
  using dir = mkdtempDisposableSync(`${tmpdir()}/friction-codex-`);
  const codex = installCodex(dir.path, { result: JSON.stringify(result) });
  const started = await server.data.startComparison(workspace.name, tried);
  assert("id" in started, JSON.stringify(started));
  const shown = await vi.waitFor(async () => {
    const investigation = await server.data.investigation(workspace.name, started.id);
    expect(investigation).toMatchObject({ underWay: null });
    return investigation;
  });
  assert(shown);
  return { id: started.id, shown, sent: codex.invocation() };
}

test("a comparison checks a Finding against every Source its Investigation examined", async () => {
  const opened = await openWorkspace();
  const { investigation, showing, other, later } = opened;

  const regression = { ...improvementIn(opened), effect: "regression", title: "Wrong dates" };
  const { shown } = await compared(opened, {
    finding: improvementIn(opened),
    others: [regression],
  });

  const examined = shown.sources.map((source) => source.id);
  expect(new Set(examined.slice(0, 2))).toEqual(new Set([showing, other]));
  expect(shown.sources.map(({ afterChange }) => afterChange)).toEqual([false, false, true]);
  const before = examined.indexOf(showing) + 1;
  expect(shown).toMatchObject({
    question: null,
    progress: "finished",
    findings: [],
    comparison: {
      change,
      finding: { investigation, number: 1 },
      baselineRemoved: 0,
      differences: [
        {
          effect: "improvement",
          before: { shown: 1, cameUp: 1, examined: 2 },
          after: { shown: 0, cameUp: 1, examined: 1 },
          sources: [
            { source: before, shown: true, note: "Guessed twice", records: [3] },
            { source: 3, shown: false, records: [3] },
          ],
          whatHappened: [
            {
              cited: [
                { source: 3, records: [3] },
                { source: before, records: [3] },
              ],
            },
          ],
          wasItTheChange: { explanation: "Probably.", cited: [{ source: 3, records: [3] }] },
          whatWouldSettleIt: null,
        },
        { effect: "regression", title: "Wrong dates" },
      ],
    },
  });
  expect(examined[2]).toBe(later);
});

test("a comparison is listed with the Investigations, and with the Finding that it checks", async () => {
  const opened = await openWorkspace();
  const { workspace, investigation } = opened;
  const improvement = improvementIn(opened);
  const regression = { ...improvement, effect: "regression", title: "Wrong dates" };

  const { id } = await compared(opened, { finding: improvement, others: [regression] });

  expect(await server.data.investigations(workspace.name)).toMatchObject([
    {
      id,
      findings: 0,
      comparison: { change, improvements: 1, regressions: 1, unchanged: false, unclear: false },
    },
    { id: investigation, findings: 1, comparison: null },
  ]);
  expect(await server.data.investigation(workspace.name, investigation)).toMatchObject({
    comparison: null,
    checks: [
      {
        id,
        finding: 1,
        change,
        progress: "finished",
        difference: {
          effect: "improvement",
          title: "Fewer agents guess",
          before: { shown: 1, cameUp: 1 },
          after: { shown: 0, cameUp: 1 },
        },
      },
    ],
  });
});

test("a change that made no difference is listed as that", async () => {
  const workspace = await server.createWorkspace();
  const imported = async (text: string) => (await workspace.importSession(asking(text))).source.id;
  const threeOf = async (side: string) => [
    await imported(`${side}, first`),
    await imported(`${side}, second`),
    await imported(`${side}, third`),
  ];
  const before = await threeOf("Before");
  const cited = before.map((source) => `${source}.R3`);
  const { id: investigation } = await server.investigated(workspace.id, {
    findings: [{ ...finding, whatHappened: [{ statement: "All guessed.", evidence: cited }] }],
  });
  const after = await threeOf("After");
  const evidence = after.map((source) => `${source}.R3`);
  const started = {
    workspace,
    tried: { investigation, finding: 1, change, after, analyst: "codex" as const },
  };

  await compared(started, {
    finding: {
      effect: "unchanged",
      title: "Agents still guess",
      summary: "All three guessed again.",
      situation: "When dates overlapped",
      sources: [...before, ...after].map((source) => met(source, true)),
      whatHappened: [{ statement: "All guessed again.", evidence }],
      wasItTheChange: { explanation: "They didn't use the free day.", evidence },
    },
    others: [],
  });

  expect(await server.data.investigations(workspace.name)).toMatchObject([
    { comparison: { improvements: 0, regressions: 0, unchanged: true, unclear: false } },
    { comparison: null },
  ]);
});

test("a comparison that can't tell says what would settle it", async () => {
  const opened = await openWorkspace();
  const unclear = {
    ...improvementIn(opened),
    effect: "unclear",
    sources: [met(opened.showing, true)],
    whatWouldSettleIt: "Have an agent plan a cycle right after another one.",
  };

  const { shown } = await compared(opened, { finding: unclear, others: [] });

  expect(shown.comparison?.differences).toMatchObject([
    {
      after: { shown: 0, cameUp: 0, examined: 1 },
      whatWouldSettleIt: "Have an agent plan a cycle right after another one.",
    },
  ]);
  expect(await server.data.investigations(opened.workspace.name)).toMatchObject([
    { comparison: { improvements: 0, regressions: 0, unchanged: false, unclear: true } },
    {},
  ]);
});

// The rest of a session that went on may come from after the Change.
test("the Baseline ends where the Investigation did", async () => {
  const opened = await openWorkspace();
  const { workspace, shows, showing } = opened;
  const more = { ...request, turn: 2, text: "Now with the new version" };
  await workspace.importSession({
    ...shows,
    records: [...shows.records, more, { ...answer, turn: 2 }],
  });

  const { shown, sent } = await compared(opened, { finding: improvementIn(opened), others: [] });

  expect(shown.progress).toBe("finished");
  expect(sent).toHaveProperty(["records", `${showing}.R4`]);
  expect(sent).not.toHaveProperty(["records", `${showing}.R5`]);
});

test("a session that went on counts only as far as the Baseline goes", async () => {
  const opened = await openWorkspace();
  const { workspace, shows, later } = opened;
  const more = Array.from({ length: 30 }, () => ({
    ...request,
    turn: 2,
    text: "Look again. ".repeat(3500),
  }));
  await workspace.importSession({ ...shows, records: [...shows.records, ...more] });

  const { shown } = await compared(opened, { finding: improvementIn(opened), others: [] });

  expect(shown.progress).toBe("finished");
  expect(shown.sources).toMatchObject([{ records: 4 }, { records: 4 }, { id: later }]);
});

test("a comparison goes on without the Sources that were removed, and says how many", async () => {
  const opened = await openWorkspace();
  await opened.workspace.remove({ id: opened.other, recordCount: 4 });

  const { shown } = await compared(opened, { finding: improvementIn(opened), others: [] });

  expect(shown.comparison?.baselineRemoved).toBe(1);
  expect(shown.sources).toHaveLength(2);
});

test("a comparison outlives the Finding that it checks", async () => {
  const opened = await openWorkspace();
  const { id } = await compared(opened, { finding: improvementIn(opened), others: [] });

  const { data } = server;
  const { name } = opened.workspace;
  expect(await data.deleteInvestigation(name, opened.investigation)).toBeUndefined();

  expect(await data.investigation(name, id)).toMatchObject({
    comparison: { change, finding: null, differences: [{ title: "Fewer agents guess" }] },
  });
});

test("a comparison whose analyst failed keeps what it checked, and its Finding says so", async () => {
  const { workspace, investigation, later, tried } = await openWorkspace();
  using dir = mkdtempDisposableSync(`${tmpdir()}/friction-codex-`);
  installCodex(dir.path, { exitCode: 1 });
  const started = await server.data.startComparison(workspace.name, tried);
  assert("id" in started, JSON.stringify(started));

  await vi.waitFor(async () =>
    expect(await server.data.investigation(workspace.name, started.id)).toMatchObject({
      progress: "failed",
      sources: [{ afterChange: false }, { afterChange: false }, { id: later, afterChange: true }],
      comparison: { change, finding: { investigation, number: 1 }, differences: [] },
    }),
  );
  expect(await server.data.investigations(workspace.name)).toMatchObject([
    { id: started.id, progress: "failed", comparison: { change } },
    { id: investigation },
  ]);
  expect(await server.data.investigation(workspace.name, investigation)).toMatchObject({
    checks: [{ id: started.id, finding: 1, change, progress: "failed", difference: null }],
  });
});

test("a Source keeps its side of a comparison once it was removed", async () => {
  const opened = await openWorkspace();
  const { workspace, later } = opened;
  const { id } = await compared(opened, { finding: improvementIn(opened), others: [] });
  await workspace.remove({ id: later, recordCount: 4 });

  const shown = await server.data.investigation(workspace.name, id);

  expect(shown?.sources).toMatchObject([
    { afterChange: false },
    { afterChange: false },
    { id: later, summary: null, afterChange: true },
  ]);
});

test("a comparison has no Finding to check a Change against", async () => {
  const opened = await openWorkspace();
  const { id } = await compared(opened, { finding: improvementIn(opened), others: [] });

  const refused = await server.data.startComparison(opened.workspace.name, {
    ...opened.tried,
    investigation: id,
  });

  expect(refused).toEqual({ problem: matching(/^This finding is gone/) });
});

const matching = (words: RegExp): unknown => expect.stringMatching(words);

test.for([
  ["no change", { change: " " }, /^Describe the change in at most 2,000/],
  ["no Source from after it", { after: [] }, /^Choose at least one source/],
  ["a Source that's gone", { after: [`src_${randomUUID()}`] }, /^Some of these sources are gone/],
  ["a Finding that isn't there", { finding: 2 }, /^This finding is gone/],
  ["no Investigation", { investigation: "inv_other" }, /^This finding is gone/],
] as const)("%s is refused before anything is sent", async ([, wrong, problem]) => {
  const { workspace, tried } = await openWorkspace();
  const given = { ...tried, ...wrong };

  const refused = await server.data.startComparison(workspace.name, {
    ...given,
    after: [...given.after],
  });

  expect(refused).toEqual({ problem: matching(problem) });
  expect(await server.data.investigations(workspace.name)).toHaveLength(1);
});

test("a comparison needs a Source from before the Change", async () => {
  const { workspace, showing, other, tried } = await openWorkspace();
  await workspace.remove({ id: showing, recordCount: 4 });
  await workspace.remove({ id: other, recordCount: 4 });

  expect(await server.data.startComparison(workspace.name, tried)).toEqual({
    problem: matching(/^Every source from before the change was removed/),
  });
});

test("a Source from before the Change can't also come from after it", async () => {
  const { workspace, showing, tried } = await openWorkspace();

  const refused = await server.data.startComparison(workspace.name, { ...tried, after: [showing] });

  expect(refused).toEqual({ problem: matching(/^Choose at least one source/) });
});

test("too many Records are refused, without asking for fewer from before the Change", async () => {
  const { workspace, tried } = await openWorkspace();
  const long = Array.from({ length: 30 }, () => ({
    ...request,
    text: "Look again. ".repeat(3500),
  }));
  const { source } = await workspace.importSession({
    ...session(request, ...long),
    externalId: randomUUID(),
  });

  const refused = await server.data.startComparison(workspace.name, {
    ...tried,
    after: [...tried.after, source.id],
  });

  expect(refused).toEqual({
    problem: matching(
      /^Together these sources hold 1\.\d million .* Choose fewer from after the change\. /,
    ),
  });
});
