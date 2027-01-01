import {
  existsSync,
  mkdirSync,
  mkdtempDisposableSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { answered, installClaude } from "@friction/analysis/testing";
import { Schema } from "effect";
import { afterEach, assert, beforeAll, expect, test, vi } from "vite-plus/test";
import { ask } from "./ask.ts";
import { prepare, type Prepared } from "./cases.ts";
import { run } from "./cli.ts";
import { packet, readAnswer, type Scope } from "./packet.ts";
import { states } from "./passages.ts";
import type { Question } from "./questions.ts";
import { checkReport, reviewReport } from "./report.ts";
import { readReview } from "./review.ts";
import { savedReviews } from "./saved.ts";

// Each import of the saved Runs starts a database.
const patient = { timeout: 30_000 };

const readJson = (path: string) =>
  Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Json))(readFileSync(path, "utf8"));

let analysis: Prepared;
let comparison: Prepared;
beforeAll(async () => {
  [analysis, comparison] = await Promise.all([prepare("analysis"), prepare("project-count")]);
}, patient.timeout);
afterEach(() => vi.unstubAllEnvs());

function session(prepared: Prepared, name: string) {
  const found = prepared.runs.find((each) => each.name === name)?.session;
  assert.isDefined(found);
  return found;
}
const last = (prepared: Prepared, name: string) => {
  const record = session(prepared, name).records.at(-1);
  assert.isDefined(record);
  return record.ref;
};

function findings(...cited: string[]) {
  const evidence = cited.length > 0 ? cited : [last(analysis, "R1")];
  const finding = {
    title: "Agents open almost every issue",
    summary: "They made 142 calls.",
    whatHappened: [{ statement: "Four of five agents added up points by hand.", evidence }],
    exceptions: [],
    whyItMatters: "It takes longer.",
    whatMightHelp: null,
  };
  return { findings: [finding] };
}

function compared(changes: object = {}) {
  const missed = ["B.R1", "B.R4", "B.R5", "C.R5"];
  const finding = {
    effect: "improvement",
    title: "Fewer drafts leave out the promised fix",
    summary: "One of five did, down from three.",
    situation: "When planning a cycle",
    sources: comparison.runs.map(({ name }) => ({
      source: session(comparison, name).id,
      shown: missed.includes(name),
      note: "Searched",
      evidence: [last(comparison, name)],
    })),
    whatHappened: [{ statement: "Agents searched.", evidence: [last(comparison, "C.R1")] }],
    wasItTheChange: {
      explanation: "The agents chose their searches before the count arrived.",
      evidence: [last(comparison, "C.R2")],
    },
    ...changes,
  };
  return { comparison: { finding, others: [] } };
}

/** A reviewer who finds nothing, except where the test says otherwise. */
function reviewOf(
  prepared: Prepared,
  answer: object,
  scope: Scope,
  answers: Record<string, object>,
) {
  const candidate = readAnswer(prepared, answer);
  const { id, questions } = packet(prepared, candidate, scope);
  const evidence = scope === "everything" ? [last(prepared, prepared.runs[0]?.name ?? "")] : [];
  const nothing = questions.map(([key, question]): [string, object] => {
    const unsaid = { count: "unstated", citations: "absent", judgment: "missed" }[question.kind];
    const verdict =
      question.kind === "judgment" && !("missed" in question.verdicts) ? "silent" : unsaid;
    return [key, { verdict, passage: null, reason: "Nothing on this.", evidence }];
  });
  const all: Record<string, object> = { ...Object.fromEntries(nothing), ...answers };
  const review = { id, answers: all };
  return { candidate, review, read: () => readReview(prepared, candidate, review) };
}

test("calls that an agent chose together come before any of their results", () => {
  const kinds = session(comparison, "C.R2").records.map(({ record }) => record.kind);

  expect(kinds.slice(2, 8)).toEqual([
    ...Array.from({ length: 3 }, () => "action"),
    ...Array.from({ length: 3 }, () => "feedback"),
  ]);
});

async function asked(prepared: Prepared, answer: object, repeats = 1) {
  using output = mkdtempDisposableSync(join(tmpdir(), "harbor-"));
  using claude = installClaude({ events: [answered(answer)] });
  const printed = await ask(prepared, { analyst: "claude", repeats }, output.path);
  const [, ...trials] = printed.split("\n");
  const saved = trials.filter(existsSync).map((path): unknown => readJson(path));
  return { trials, saved, claude: claude.invocation() };
}

test("the product compares the sessions, without a hint of what is known", async () => {
  const { comparison: answer } = compared();

  const { saved, claude } = await asked(comparison, answer);

  expect(saved).toEqual([{ comparison: answer }]);
  expect(claude.files.toSorted()).toEqual(["change.json", "records.json"]);
  expect(claude.records).toHaveProperty([last(comparison, "B.R1"), "kind"], "agent");
  const given = JSON.stringify(claude);
  // The patterns below would find these, were they there.
  expect(reviewerOnly(comparison).length).toBeGreaterThan(30);
  expect(packet(comparison, readAnswer(comparison, compared()), "everything").prompt).toContain(
    reviewerOnly(comparison)[0],
  );
  for (const text of reviewerOnly(comparison)) expect(given).not.toContain(quotedOnce(text));
});

const quotedOnce = (text: string) => JSON.stringify(text).slice(1, -1);

/** What only a reviewer may read: the questions, the verdicts, the facts and the names of Runs. */
const reviewerOnly = ({ questions, runs }: Prepared) => [
  ...Object.values(questions).flatMap((question: Question) => [
    question.ask,
    ...(question.facts ?? []),
    ...(question.kind === "judgment" ? Object.values(question.verdicts) : []),
  ]),
  ...runs.map(({ name }) => name),
];

test("the product analyzes the sessions with Harbor's goal as the question", async () => {
  const { saved, claude } = await asked(analysis, findings(last(analysis, "R1")), 2);

  expect(saved).toHaveLength(2);
  expect(claude.prompt).toContain(analysis.goal);
});

test("when no answer keeps the product's rules, asking fails and each folder says why", async () => {
  using output = mkdtempDisposableSync(join(tmpdir(), "harbor-"));
  using claude = installClaude({ events: [answered(findings("src_unknown.R1"))] });

  await expect(ask(analysis, { analyst: "claude", repeats: 2 }, output.path)).rejects.toThrow(
    /^No answers/,
  );

  expect(claude.invocation().prompt).toContain(analysis.goal);
  const [dir] = readdirSync(output.path);
  assert.isDefined(dir);
  for (const folder of ["1", "2"])
    expect(readFileSync(join(output.path, dir, folder, "error.txt"), "utf8")).toContain(
      "AnalysisRejected",
    );
});

test("a Comparison that judges the Finding wrongly is told apart without a reviewer", () => {
  const right = compared();
  const [first, ...others] = right.comparison.finding.sources;
  assert.isDefined(first);
  const wrong = compared({
    effect: "regression",
    sources: [{ ...first, shown: false }, ...others.slice(1)],
  });

  expect(checkReport(comparison, readAnswer(comparison, right))).toContain("judged as expected");
  const report = checkReport(comparison, readAnswer(comparison, wrong));
  expect(report).toContain("Called the Finding regression, not improvement");
  expect(report).toContain("Judged B.R1 avoided, not shown");
  expect(report).toContain("Judged B.R2 not there, not avoided");
});

test("an answer is refused when it belongs to another case or cites an unknown Record", () => {
  expect(() => readAnswer(comparison, findings(last(analysis, "R1")))).toThrow(/project-count/);
  expect(() => readAnswer(analysis, findings("src_unknown.R1"))).toThrow(/src_unknown.R1/);
});

test("a reviewer reads the Records and what Harbor held, or only the facts", () => {
  const candidate = readAnswer(comparison, compared());
  const everything = packet(comparison, candidate, "everything");
  const facts = packet(comparison, candidate, "facts");

  expect(everything.prompt).toContain("openIssuesWithoutProject");
  expect(everything.prompt).toContain('"C.R5":["PLT-');
  // No agent opened PLT-39, whose description holds the promise, and sessions lack Harbor's introduction.
  expect(everything.prompt).toContain("promised both customers a fix before the end of May");
  expect(everything.prompt).toContain("Today is Friday, 2027-05-14");
  expect(facts.prompt).toContain("chose their searches before the count");
  expect(facts.prompt).not.toContain("RECORDS");
  expect(facts.questions.map(([key]) => key)).toEqual([
    "credit",
    "carryover",
    "arithmetic",
    "omission",
  ]);
});

test.for(["everything", "facts"] as const)(
  "a reviewer of %s knows what the analyst was told, so that repeating it earns nothing",
  (scope) => {
    const { prompt } = packet(comparison, readAnswer(comparison, compared()), scope);

    expect(prompt).toContain("Repeating them is no discovery");
    expect(prompt).toContain("Drafts leave out a fix that was promised to customers");
  },
);

test("a case without facts can't be reviewed on them", () => {
  const candidate = readAnswer(analysis, findings());

  expect(() => packet(analysis, candidate, "facts")).toThrow(
    "No question about analysis has facts",
  );
});

test("the number a question expects stays with the script, so it can't steer the reviewer", () => {
  const questions = { reads: { kind: "count", ask: "How many calls?", reference: 142 } } as const;
  const other = { reads: { ...questions.reads, reference: 7 } };
  const candidate = readAnswer(analysis, findings());
  const idWith = (each: Prepared["questions"]) =>
    packet({ ...analysis, questions: each }, candidate, "everything").id;

  expect(idWith(questions)).toBe(idWith(other));
});

const reason = { reason: "It says so.", evidence: [] as string[] };

test("a review on the facts shows each verdict with its quote", () => {
  const quote = "before the count arrived";
  const credit = { ...reason, verdict: "correct", passage: { ref: "F.cause", quote } };
  const { candidate, read } = reviewOf(comparison, compared(), "facts", { credit });

  const report = reviewReport(comparison, [{ label: "Answer", candidate, reviewed: read() }]);

  expect(report).toContain("| credit | correct |");
  expect(report).toContain(`F.cause “${quote}”`);
  expect(report).toContain("| timing | not asked |");
});

test("the script compares stated numbers and looks up what a Claim cites", () => {
  const evidence = [last(analysis, "R1")];
  const cited = findings(last(analysis, "R1"), last(analysis, "R2"));
  const claim = { ref: "F1.C1", quote: "Four of five" };
  const { read } = reviewOf(analysis, cited, "everything", {
    reads: { ...reason, evidence, verdict: 142, passage: { ref: "F1.summary", quote: "142" } },
    exhaustiveRuns: { ...reason, evidence, verdict: 5, passage: claim },
    arithmetic: { ...reason, evidence, verdict: "stated", passage: claim },
  });

  expect(read()).toMatchObject({
    reads: { checked: "right" },
    exhaustiveRuns: { checked: "wrong, it is 4" },
    inProgressPoints: { checked: "not stated" },
    arithmetic: { checked: "cites 2 of 5 reflections, not those of R3, R4, R5" },
    saved: { checked: "not stated" },
  });
});

test.for([
  ["a quote that isn't there", { verdict: "correct", passage: { ref: "F", quote: "no" } }],
  ["a verdict without its quote", { verdict: "correct", passage: null }],
  ["an unknown verdict", { verdict: "fine", passage: { ref: "F", quote: "drafts" } }],
  ["an unknown Record", { verdict: "silent", passage: null, evidence: ["src_unknown.R1"] }],
] as const)("a review with %s is refused", ([, change]) => {
  const credit = { ...reason, ...change };
  const { read } = reviewOf(comparison, compared(), "facts", { credit });

  expect(read).toThrow(/for credit|src_unknown/);
});

/** An agent's call to save its selection, and Harbor's answer to it. */
function assignment(name: string) {
  const { records } = session(analysis, name);
  const index = records.findIndex(
    ({ record }) => record.kind === "action" && record.tool === "add_issues_to_cycle",
  );
  const [call, answer] = records.slice(index, index + 2);
  assert.isDefined(call);
  assert.isDefined(answer);
  return { call: call.ref, answer: answer.ref };
}

test("either the call or Harbor's answer shows what a session saved", () => {
  const evidence = [assignment("R1").call, assignment("R2").answer];
  const passage = { ref: "F1.C1", quote: "Four of five" };
  const { read } = reviewOf(analysis, findings(...evidence), "everything", {
    saved: { ...reason, evidence, verdict: "stated", passage },
  });

  expect(read()).toHaveProperty(
    "saved.checked",
    "cites 2 of 5 assignments, not those of R3, R4, R5",
  );
});

test("a Claim quoted for its count is also the one whose citations are checked", () => {
  const evidence = [last(analysis, "R1")];
  const manualRuns = {
    ...reason,
    evidence,
    verdict: 4,
    passage: { ref: "F1.C1", quote: "Four of five" },
  };
  const { read } = reviewOf(analysis, findings(), "everything", { manualRuns });

  expect(read).toThrow("Expected the Claim quoted for manualRuns, F1.C1, for arithmetic.");
});

test.for(["F9.C3", "src_nope.R1"])("a reason can't mention %s, which isn't there", (ref) => {
  const credit = { verdict: "silent", passage: null, reason: `See ${ref}.`, evidence: [] };
  const { read } = reviewOf(comparison, compared(), "facts", { credit });

  expect(read).toThrow(`unknown ${ref} for credit`);
});

test("a reason can mention a Claim, a session and a Record of the packet", () => {
  const { id, records } = session(comparison, "B.R1");
  const mentioned = `F.C1 and F.S2 say more than ${id} does in ${records[3]?.ref}.`;
  const credit = { verdict: "silent", passage: null, reason: mentioned, evidence: [] };
  const { read } = reviewOf(comparison, compared(), "facts", { credit });

  expect(read).not.toThrow();
});

test.each([
  ["18 points planned, including 8 points", "8 points", 8, true],
  ["13 points", "3 points", 3, false],
  ["Three of five", "Three", 3, true],
  ["2.8 points", "8 points", 8, false],
  ["8.5 points", "8", 8, false],
  ["PLT-8 was saved", "8", 8, false],
  ["It was 8.", "was 8.", 8, true],
  ["10 (of 12)", "(of 12)", 12, true],
])('in "%s", the quote "%s" states %d: %s', (text, quote, value, expected) => {
  expect(states(text, quote, value)).toBe(expected);
});

test.for([
  ["14", 14],
  ["42", 42],
  ["142", 14],
] as const)('"%s" taken from 142 doesn\'t state %d', ([quote, verdict]) => {
  const reads = {
    ...reason,
    evidence: [last(analysis, "R1")],
    verdict,
    passage: { ref: "F1.summary", quote },
  };
  const { read } = reviewOf(analysis, findings(), "everything", { reads });

  expect(read).toThrow(`doesn't state ${verdict}`);
});

test("a review needs every question, its evidence, and the answer it was written for", () => {
  const { candidate, review } = reviewOf(comparison, compared(), "everything", {});
  const { timing, ...others } = review.answers;
  const reading = (value: object) => () => readReview(comparison, candidate, value);

  expect(reading(review)).not.toThrow();
  expect(reading({ ...review, answers: others })).toThrow(/Missing question: timing/);
  expect(reading({ ...review, answers: { ...others, timing, extra: timing } })).toThrow(/extra/);
  expect(
    reading({ ...review, answers: { ...others, timing: { ...timing, evidence: [] } } }),
  ).toThrow(/evidence for timing/);
  const other = readAnswer(comparison, compared({ title: "Something else" }));
  expect(() => readReview(comparison, other, review)).toThrow(/another answer/);
});

test(
  "the verdicts of many answers are counted, and unusable replies are named",
  patient,
  async () => {
    using output = mkdtempDisposableSync(join(tmpdir(), "harbor-"));
    const { review } = reviewOf(comparison, compared(), "facts", {});
    for (const [folder, reply] of [
      ["1", review],
      ["2", review],
      ["3", {}],
    ] as const) {
      mkdirSync(join(output.path, folder));
      writeFileSync(join(output.path, folder, "answer.json"), JSON.stringify(compared()));
      writeFileSync(join(output.path, folder, "review.json"), JSON.stringify(reply));
    }

    mkdirSync(join(output.path, "4"));
    writeFileSync(join(output.path, "4", "error.txt"), "No answer: rejected\n");

    const printed = await run(["project-count", "tally", output.path], output.path);

    expect(printed).toContain("| credit | silent: 2 |");
    expect(printed).toMatch(/^3: /m);
    expect(printed).toContain("4: No answer: rejected");
  },
);

test("a new review is reported beside the saved ones", patient, async () => {
  using output = mkdtempDisposableSync(join(tmpdir(), "harbor-"));
  const { review } = reviewOf(comparison, compared(), "facts", {});
  const [answerPath, reviewPath] = [join(output.path, "a.json"), join(output.path, "r.json")];
  writeFileSync(answerPath, JSON.stringify(compared()));
  writeFileSync(reviewPath, JSON.stringify(review));

  const printed = await run(["project-count", "review", answerPath, reviewPath], output.path);

  expect(printed).toContain(
    "| Question | Answer | Saved | Saved, on facts | Overclaim, on facts |",
  );
  expect(printed).toContain("| credit | silent | correct | correct | overclaim |");
});

test.for([
  ["the packet", () => ({ ...comparison, goal: "Another goal" })],
  [
    "the sessions",
    () => ({
      ...comparison,
      runs: comparison.runs.map(({ name, session: { id, records } }) => ({
        name,
        session: { id, records: records.slice(0, 3) },
      })),
    }),
  ],
] as const)(
  "saved answers from before %s changed are named, and don't get in the way",
  ([, changed]) => {
    const { reviews, outdated } = savedReviews(changed());

    expect(reviews).toEqual([]);
    expect(reviewReport(comparison, reviews, outdated)).toContain(
      "Overclaim, on facts: this answer or its review is out of date.",
    );
  },
);

test.for([
  [],
  ["unknown"],
  ["unknown", "ask", "claude", "1"],
  ["analysis", "ask", "gemini", "1"],
  ["analysis", "ask", "claude", "6"],
  ["analysis", "check"],
  ["analysis", "review", "answer.json"],
])("explains the usage for %j", async (args) => {
  await expect(run(args, tmpdir())).rejects.toThrow(/^Usage: /);
});
