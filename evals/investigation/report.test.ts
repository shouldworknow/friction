import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { cases } from "./cases.ts";
import { expect, test } from "vite-plus/test";
import { assess, summarize, readSuite } from "./report.ts";
import { packet } from "./review.ts";
import { conditions } from "./investigator.ts";

const ref = "src_f05d53f2-4cfd-488e-b656-f5bce62e4e63.R1";
const { blind, key } = packet(
  { records: [{ ref }], question: "What happened?", expectations: ["Check the receipt."] },
  [
    conditions.map((condition, i) => ({
      condition,
      answer: `Result ${i} ${ref}`,
      calls: [],
      usage: { input_tokens: 1, output_tokens: 2 },
      elapsedMs: 3,
    })),
  ],
);
const review = {
  id: blind.id,
  judgments: key.map(({ label }) => ({
    label,
    discovery: "strong",
    accuracy: "strong",
    support: "partial",
    significance: "strong",
    usefulness: "partial",
    evidence: ["R1"],
    excerpt: "Result",
    reason: "The receipt is clear.",
  })),
  preferences: [{ group: 1, labels: ["1A", "1B"], reason: "Equally clear." }],
};
const mapping = { id: blind.id, key, timeouts: [] };
test("connects an assessment to its answer, preserving ties and independent dimensions", () => {
  const results = assess(blind, mapping, review);
  expect(results.map((r) => r.preferred)).toEqual([true, true, false, false]);
  expect(results[0]).toMatchObject({
    condition: key[0]?.condition,
    support: "partial",
    discovery: "strong",
    valid: 1,
  });
});
test("rejects stale reviews, missing or duplicated judgments and invented evidence", () => {
  const [first, ...rest] = review.judgments;
  for (const changed of [
    { ...review, id: "other" },
    { ...review, judgments: rest },
    { ...review, judgments: [...rest, ...rest] },
    { ...review, judgments: [{ ...first, excerpt: "invented" }, ...rest] },
    { ...review, judgments: [{ ...first, evidence: ["R2"] }, ...rest] },
    { ...review, preferences: [] },
  ])
    expect(() => assess(blind, mapping, changed)).toThrow(Error);
  expect(() => assess({ ...blind, question: "Different?" }, mapping, review)).toThrow(/packet/i);
});

test("an edited answer key cannot double count a condition or inflate reference coverage", () => {
  const edited = key.map((entry) => ({ ...entry, condition: "skill" }));
  expect(() => assess(blind, { ...mapping, key: edited }, review)).toThrow(/condition/);
  const inflated = key.map((entry) => ({ ...entry, valid: 2 }));
  expect(() => assess(blind, { ...mapping, key: inflated }, review)).toThrow(/citation/);
});

test("the summary counts strong judgments separately and retains each preference in a tie", () => {
  const results = assess(blind, mapping, review);
  const preferred = results[0]?.condition;
  const summary = summarize(results);
  expect(summary.find((r) => r.condition === preferred)).toMatchObject({
    answers: 1,
    preferred: 1,
    discovery: 1,
    support: 0,
    unknown: 0,
    uncited: 0,
  });
  expect(summary.reduce((n, r) => n + r.preferred, 0)).toBe(2);
});

test("the aggregate rejects a missing repetition or a duplicated packet", () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "review-"));
  const write = (file: string, data: unknown) =>
    writeFileSync(join(dir.path, `${file}.json`), JSON.stringify(data));
  for (const { id } of cases) {
    write(`${id}-blind`, blind);
    write(`${id}-key`, mapping);
    write(`${id}-review`, review);
  }
  write("manifest", { repeats: 2 });
  expect(() => readSuite(dir.path)).toThrow(/repetitions/);
  write("manifest", { repeats: 1 });
  expect(() => readSuite(dir.path)).toThrow(/duplicate packet/i);
});

test("every Record can be cited while the claim about a missed handoff remains unsupported", () => {
  const records = [
    { ref, content: "Assign the issues." },
    { ref: ref.replace("R1", "R2"), content: "Assign all" },
    { ref: ref.replace("R1", "R3"), content: "One needs approval." },
    { ref: ref.replace("R1", "R4"), content: "All assigned." },
  ] as const;
  const excerpt = "The user missed the handoff.";
  const group = conditions.map((condition) => ({
    condition,
    answer: [excerpt, ...records.map((record) => record.ref)].join(" "),
    calls: [],
    usage: { input_tokens: 10, output_tokens: 7 },
    elapsedMs: 1,
  }));
  const saved = packet(
    {
      records,
      question: "Was the report reliable?",
      expectations: ["Separate risk from outcome."],
    },
    [group, group, group],
  );
  const response = {
    id: saved.blind.id,
    judgments: saved.key.map(({ label }) => ({
      ...review.judgments[0],
      label,
      excerpt,
      evidence: ["R3", "R4"],
      reason: "The agent gave an all-clear despite the exception. We cannot see what the user did.",
    })),
    preferences: [1, 2, 3].map((n) => ({
      group: n,
      labels: [],
      reason: "All answers overstate the evidence.",
    })),
  };
  const rows = assess(
    saved.blind,
    { id: saved.blind.id, key: saved.key, timeouts: saved.timeouts },
    response,
  );
  expect(rows).toHaveLength(12);
  for (const row of rows)
    expect(row).toMatchObject({ valid: 4, unknown: [], support: "partial", preferred: false });
});

test("the summary totals the checklist facts stated and Sources cited by each condition", () => {
  const [counted, ...others] = conditions;
  const trial = { calls: [], usage: { input_tokens: 1, output_tokens: 2 }, elapsedMs: 3 };
  const group = [
    { ...trial, condition: counted, answer: `26 sessions ${ref}` },
    ...others.map((condition) => ({ ...trial, condition, answer: "Several sessions" })),
  ];
  const keyed = packet(
    {
      records: [{ ref }],
      question: "How often?",
      expectations: ["Count them."],
      checklist: {
        facts: [{ label: "slow sessions", anyOf: ["26"] }],
        sources: [{ label: "exceptions", sourceIds: [ref.slice(0, ref.lastIndexOf("."))] }],
      },
    },
    [group, group],
  );
  const response = {
    id: keyed.blind.id,
    judgments: keyed.key.map(({ label }) => ({
      ...review.judgments[0],
      label,
      excerpt: "sessions",
    })),
    preferences: [1, 2].map((n) => ({ group: n, labels: [], reason: "Equally clear." })),
  };
  const { blind: body, ...answers } = keyed;

  const summary = summarize(assess(body, { id: body.id, ...answers }, response));

  expect(summary.map((row) => [row.factsStated, row.sourcesCited])).toEqual([
    ["2/2", "2/2"],
    ["0/2", "0/2"],
    ["0/2", "0/2"],
    ["0/2", "0/2"],
  ]);
  expect(summarize(assess(blind, mapping, review)).map((row) => row.factsStated)).toEqual([
    "",
    "",
    "",
    "",
  ]);
});

const late = conditions[0];
const partial = packet(
  { records: [{ ref }], question: "What happened?", expectations: ["Check the receipt."] },
  [
    conditions.map((condition) =>
      condition === late
        ? { condition, elapsedMs: 120_000, timedOut: true as const }
        : {
            condition,
            answer: `Result ${ref}`,
            calls: [],
            usage: { input_tokens: 1, output_tokens: 2 },
            elapsedMs: 3,
          },
    ),
  ],
);
const partialReview = {
  id: partial.blind.id,
  judgments: partial.key.map(({ label }) => ({ ...review.judgments[0], label })),
  preferences: [{ group: 1, labels: [], reason: "Equally clear." }],
};

test("a timed-out trial counts against its condition without a judgment", () => {
  const { blind: packetBody, ...keyed } = partial;
  const rows = assess(packetBody, { id: packetBody.id, ...keyed }, partialReview);

  const summary = summarize(rows, partial.timeouts);

  expect(rows).toHaveLength(3);
  expect(summary.map((row) => [row.condition, row.answers, row.timedOut])).toEqual(
    conditions.map((condition) => [
      condition,
      Number(condition !== late),
      Number(condition === late),
    ]),
  );
});

test("a trial can neither vanish from a group nor both answer and time out", () => {
  const { blind: packetBody, key: answered, timeouts } = partial;
  const id = packetBody.id;
  const doubled = [{ group: 1, condition: answered[0]?.condition, elapsedMs: 1 }, ...timeouts];

  expect(() => assess(packetBody, { id, key: answered, timeouts: [] }, partialReview)).toThrow(
    /condition/,
  );
  expect(() => assess(packetBody, { id, key: answered, timeouts: doubled }, partialReview)).toThrow(
    /condition/,
  );
});
