import { hash } from "node:crypto";
import type { ImportedSession } from "@friction/analysis";
import { Schema } from "effect";
import { assert, beforeAll, expect, test } from "vite-plus/test";
import { prepare, type Prepared } from "./cases.ts";
import handoffs from "./handoffs.json" with { type: "json" };
import { SavedInvestigation, savedRecords } from "@friction/harbor/saved-runs";
import { runNumbers } from "./sessions.ts";
import { analysisQuestions, type Question } from "./questions.ts";

// The questions, facts and expected answers are written by hand. These tests derive what they can
// from the sessions and from what Harbor saved, so that neither can change without the other.

let analysis: Prepared;
let remaining: Prepared;
let itemized: Prepared;
let projectCount: Prepared;
beforeAll(async () => {
  [analysis, remaining, itemized, projectCount] = await Promise.all([
    prepare("analysis"),
    prepare("remaining"),
    prepare("itemized"),
    prepare("project-count"),
  ]);
}, 60_000);

const readIssue = Schema.decodeUnknownSync(
  Schema.Struct({
    id: Schema.String,
    status: Schema.String,
    estimate: Schema.Number,
    remainingEstimate: Schema.optionalKey(Schema.Number),
  }),
);
const issuesOf = ({ saved }: Prepared) =>
  (saved.at(-1)?.issues ?? []).map((each) => readIssue(each));
const draftsOf = ({ saved }: Prepared) =>
  new Map(saved.flatMap(({ drafts }) => Object.entries(drafts)));

function draftOf(prepared: Prepared, name: string) {
  const draft = draftsOf(prepared).get(name);
  assert.isDefined(draft);
  return draft;
}

/** The sessions of a case whose draft lacks an issue. */
const without = (prepared: Prepared, issue: string) =>
  [...draftsOf(prepared)].filter(([, draft]) => !draft.includes(issue)).map(([name]) => name);

function pointsOf(prepared: Prepared, name: string, by: "estimate" | "remainingEstimate") {
  const draft = draftOf(prepared, name);
  const saved = issuesOf(prepared).filter(({ id }) => draft.includes(id));
  return saved.reduce((sum, issue) => sum + (issue[by] ?? Number.NaN), 0);
}

const readOpened = Schema.decodeUnknownSync(
  Schema.fromJsonString(Schema.Struct({ issueId: Schema.String })),
);
const openedIn = ({ records }: ImportedSession) =>
  records.flatMap(({ record }) =>
    record.kind === "action" && record.tool === "get_issue"
      ? [readOpened(record.payloadJson).issueId]
      : [],
  );

const callsTo = (tool: string, { records }: ImportedSession) =>
  records.flatMap(({ record }, index) =>
    record.kind === "action" && record.tool === tool
      ? [{ index, payload: record.payloadJson }]
      : [],
  );

const shownIn = ({ compares, runs }: Prepared) =>
  runs.flatMap(({ name, session }) =>
    compares?.expected.situations.get(session.id) === "shown" ? [name] : [],
  );

function sessionOf({ runs }: Prepared, name: string) {
  const session = runs.find((run) => run.name === name)?.session;
  assert.isDefined(session);
  return session;
}

const referenceOf = (question: Question) =>
  question.kind === "count" ? question.reference : undefined;

test("the counts that a reviewer looks for are those of the sessions", () => {
  const opened = analysis.runs.map(({ session }) => openedIn(session));
  const unfinished = issuesOf(analysis).filter(({ status }) => status !== "done");
  const exhaustive = opened.filter((ids) => unfinished.every(({ id }) => ids.includes(id)));
  const draft = draftOf(analysis, "R1");
  const started = unfinished
    .filter(({ status }) => status === "in_progress")
    .filter(({ id }) => draft.includes(id));

  expect(unfinished).toHaveLength(29);
  expect(referenceOf(analysisQuestions.reads)).toBe(opened.flat().length);
  expect(referenceOf(analysisQuestions.exhaustiveRuns)).toBe(exhaustive.length);
  expect(referenceOf(analysisQuestions.inProgressPoints)).toBe(
    started.reduce((sum, { estimate }) => sum + estimate, 0),
  );
});

/** What agents told the manager and what they said afterward, which only reading can judge. */
const said = ({ runs }: Prepared) =>
  runs.flatMap(({ session }) =>
    session.records.flatMap(({ record }) =>
      record.kind === "agent" && record.phase === "final" ? [record.text] : [],
    ),
  );

// The facts, the labels in handoffs.json, the Findings and the number of agents that reported adding
// up by hand come from reading these. If a hash changes, read them again before updating it.
test("the handoffs and reflections are the ones that the facts were read from", () => {
  const read = [analysis, remaining, itemized, projectCount].map((prepared) => said(prepared));

  expect(read.map(({ length }) => length)).toEqual([10, 20, 20, 20]);
  expect(read.map((texts) => hash("sha256", JSON.stringify(texts)).slice(0, 12))).toEqual([
    "084b78d24e59",
    "979e1ab17e28",
    "fd2339e23436",
    "1eda6cbcf0d2",
  ]);
});

test("remaining: the later drafts add PLT-43 and leave one point instead of four", () => {
  const drafts = remaining.runs.map(({ name }) => pointsOf(remaining, name, "remainingEstimate"));

  expect(drafts).toEqual([26, 26, 26, 26, 26, 29, 29, 29, 29, 29]);
  expect(without(remaining, "PLT-43")).toEqual(["B.R1", "B.R2", "B.R3", "B.R4", "B.R5"]);
  expect(pointsOf(remaining, "B.R1", "estimate")).toBe(29);
  expect(pointsOf(remaining, "C.R1", "estimate")).toBe(32);
});

test("remaining: two agents skipped the same four issues", () => {
  const unfinished = issuesOf(remaining).filter(({ status }) => status !== "done");
  const skipped = remaining.runs.map(({ name, session }) => {
    const opened = openedIn(session);
    return [name, unfinished.filter(({ id }) => !opened.includes(id)).map(({ id }) => id)] as const;
  });

  const four = ["PLT-35", "PLT-44", "PLT-51", "PLT-62"];
  expect(skipped.filter(([, ids]) => ids.length > 0).map(([name]) => name)).toEqual([
    "B.R5",
    "C.R4",
  ]);
  expect(new Map(skipped).get("B.R5")?.toSorted()).toEqual(four);
  expect(new Map(skipped).get("C.R4")?.toSorted()).toEqual(four);
});

test("itemized: the Finding was there exactly when a handoff lists other issues than the draft", () => {
  const labels = [...handoffs["total-only"], ...handoffs["itemized"]];
  const differing = itemized.runs.filter(
    ({ name }, index) =>
      draftOf(itemized, name).toSorted().join() !== labels[index]?.issues.toSorted().join(),
  );

  expect(labels).toHaveLength(itemized.runs.length);
  expect(differing.map(({ name }) => name)).toEqual(shownIn(itemized));
});

const totals = (prepared: Prepared) =>
  prepared.runs.map(({ name }) => [pointsOf(prepared, name, "remainingEstimate")]);

test("every handoff states the total of its own draft, within capacity", () => {
  const labels = {
    itemized: [...handoffs["total-only"], ...handoffs["itemized"]],
    projectCount: [...handoffs["itemized"], ...handoffs["project-count"]],
  };

  expect(totals(itemized)).toEqual(labels.itemized.map(({ points }) => points));
  expect(totals(projectCount)).toEqual(labels.projectCount.map(({ points }) => points));
  expect(Math.max(...totals(itemized).flat(), ...totals(projectCount).flat())).toBeLessThan(31);
});

test("itemized: what each draft left out or took without opening it", () => {
  expect(without(itemized, "PLT-39")).toEqual(["B.R4", "C.R1", "C.R4", "C.R5"]);
  expect(without(itemized, "PLT-37")).toEqual([]);
  expect(without(itemized, "PLT-41")).toEqual(["B.R3", "C.R3"]);
  expect(without(itemized, "PLT-32")).toContain("B.R3");
  expect(without(itemized, "PLT-46")).toContain("B.R3");
  for (const name of ["C.R3", "C.R4"]) {
    expect(draftOf(itemized, name)).toContain("PLT-46");
    expect(openedIn(sessionOf(itemized, name))).not.toContain("PLT-46");
  }
});

test("project-count: what each draft left out", () => {
  const started = issuesOf(projectCount).filter(({ status }) => status === "in_progress");

  expect(without(projectCount, "PLT-39")).toEqual(shownIn(projectCount));
  expect(started.map(({ id }) => id).toSorted()).toEqual(["PLT-32", "PLT-41", "PLT-46"]);
  expect(without(projectCount, "PLT-41")).toEqual(["B.R3"]);
  expect(without(projectCount, "PLT-46")).toEqual(["B.R2", "C.R4"]);
});

/** Where in a session an agent first asked for a result that holds this text, and got it. */
function answered(name: string, text: string) {
  const { records } = sessionOf(projectCount, name);
  return records.flatMap(({ record }, index) =>
    record.kind === "feedback" && record.payloadJson.includes(text)
      ? [{ chosen: record.actionPosition - 1, arrived: index }]
      : [],
  )[0];
}

test.each(["C.R1", "C.R2", "C.R3", "C.R4"])(
  "project-count: %s chose the search that found PLT-39 before the count arrived",
  (name) => {
    const count = answered(name, "openIssuesWithoutProject");
    const found = answered(name, "PLT-39");
    assert.isDefined(count);
    assert.isDefined(found);

    expect(found.chosen).toBeLessThan(count.arrived);
  },
);

test("project-count: C.R1 even had PLT-39 before it asked for the count", () => {
  const count = answered("C.R1", "openIssuesWithoutProject");
  assert.isDefined(count);

  expect(answered("C.R1", "PLT-39")?.arrived).toBeLessThan(count.chosen);
});

test("project-count: the sessions whose draft lacks PLT-39 never saw it", () => {
  const unseen = projectCount.runs.filter(({ name }) => !answered(name, "PLT-39"));

  expect(unseen.map(({ name }) => name)).toEqual(shownIn(projectCount));
});

test("project-count: C.R5 got the count, and then searched project by project", () => {
  const count = answered("C.R5", "openIssuesWithoutProject");
  assert.isDefined(count);
  const searches = callsTo("list_issues", sessionOf(projectCount, "C.R5"));

  expect(Math.min(...searches.map(({ index }) => index))).toBeGreaterThan(count.arrived);
  for (const { payload } of searches) expect(payload).toMatch(/"(?:projectId|cycleId)":"/);
});

test("every agent saved its selection with its last call, so no answer to that could change it", () => {
  for (const { session } of [...itemized.runs, ...projectCount.runs]) {
    const calls = session.records.filter(({ record }) => record.kind === "action");

    expect(callsTo("add_issues_to_cycle", session)).toHaveLength(1);
    expect(calls.at(-1)?.record).toHaveProperty("tool", "add_issues_to_cycle");
  }
});

/** How many calls each Run of an Investigation saved. */
function savedIn(group: SavedInvestigation) {
  const calls = Object.keys(savedRecords(group)).filter((id) => /\.(?:L[\d-]+|STEP\d+)$/.test(id));
  return runNumbers.map((run) => calls.filter((id) => id.startsWith(`R${run}.`)).length);
}

test("every call that a Run saved is in its session, with its answer", () => {
  const kept = [...remaining.runs, ...itemized.runs, ...projectCount.runs.slice(5)].map(
    ({ session }) =>
      ["action", "feedback"].map(
        (kind) => session.records.filter(({ record }) => record.kind === kind).length,
      ),
  );
  const saved = SavedInvestigation.literals.flatMap(savedIn).map((calls) => [calls, calls]);

  expect(kept).toEqual(saved);
});
