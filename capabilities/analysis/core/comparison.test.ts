import { SourceId } from "@friction/sources/core";
import { expect, test } from "vite-plus/test";
import { comparisonRequest, countsOf, type Difference } from "./comparison.ts";

const sourceId = (number: number) =>
  SourceId.make(`src_00000000-0000-4000-8000-${String(number).padStart(12, "0")}`);
const first = sourceId(1);
const second = sourceId(2);
const third = sourceId(3);
const fourth = sourceId(4);
const at = (id: SourceId, position = 1) => `${id}.R${position}`;

const records = Object.fromEntries(
  [first, second, third, fourth].flatMap((id) => [
    [at(id, 1), { text: "Plan a cycle" }],
    [at(id, 2), { text: "Overlaps Cycle 31" }],
  ]),
);
const checked = {
  change: "The answer now names the free days.",
  finding: {
    title: "Agents guess a free day",
    summary: "One agent guessed twice.",
    whatHappened: [{ statement: "It guessed twice.", evidence: [at(first)] }],
    exceptions: [],
    whyItMatters: "Each guess costs a call.",
    whatMightHelp: "Name the free days.",
  },
};
const { request } = comparisonRequest(
  records,
  { before: [first, second], after: [third, fourth] },
  checked,
);

const met = (source: SourceId, shown: boolean) => ({
  source,
  shown,
  note: shown ? "Failed again" : "Fixed in one try",
  evidence: [at(source)],
});
const improvement = {
  effect: "improvement",
  title: "Fewer agents failed again",
  summary: "One of two failed again, down from both.",
  situation: "When dates overlapped",
  sources: [met(first, true), met(second, true), met(third, false), met(fourth, true)],
  whatHappened: [{ statement: "One agent used the free day.", evidence: [at(third, 2)] }],
  wasItTheChange: { explanation: "Probably.", evidence: [at(third, 2)] },
} as const satisfies Difference;
const unclear = {
  ...improvement,
  effect: "unclear",
  sources: [met(first, true)],
  wasItTheChange: { explanation: "Nobody saw the new error.", evidence: [] },
  whatWouldSettleIt: "Have an agent plan a cycle right after another one.",
} as const;

const answer = (finding: object, others: object[] = []) => ({ finding, others });

test("a Comparison answers for the Finding and reports what else differs", () => {
  const regression = { ...improvement, effect: "regression", title: "More left a cycle open" };

  expect(request.validate(answer(improvement))).toEqual(answer(improvement));
  expect(request.validate(answer(improvement, [regression]))).toEqual(
    answer(improvement, [regression]),
  );
});

test("a Comparison can't tell when the situation never came up again", () => {
  expect(request.validate(answer(unclear))).toEqual(answer(unclear));
});

test("what else differs is left out unless Friction can tell which way it went", () => {
  expect(() => request.validate(answer(improvement, [unclear]))).toThrow(/others/);
});

test.for([
  { side: "before", sources: [met(third, false)] },
  { side: "after", sources: [met(first, true)] },
])("only a situation that came up on both sides got better: $side is missing", ({ sources }) => {
  for (const effect of ["improvement", "regression"])
    expect(() => request.validate(answer({ ...improvement, effect, sources }))).toThrow(
      "must come up both before and after",
    );
});

test("something as common after the Change as before didn't get better or worse", () => {
  const sources = [met(first, true), met(second, false), met(third, true), met(fourth, false)];

  expect(() => request.validate(answer({ ...improvement, sources }))).toThrow(
    "as common after the Change as before",
  );
});

test.for([
  { problem: "no Evidence", evidence: [] },
  { problem: "Evidence from before the Change alone", evidence: [at(first)] },
])("a Change with $problem of its use isn't credited", ({ evidence }) => {
  const wasItTheChange = { explanation: "Probably.", evidence };

  expect(() => request.validate(answer({ ...improvement, wasItTheChange }))).toThrow(
    "must cite a Record that shows the Change in use",
  );
});

test.for([
  {
    problem: "a Source it wasn't given",
    sources: [...improvement.sources, met(sourceId(9), true)],
    message: "Unknown Source",
  },
  {
    problem: "the same Source twice",
    sources: [...improvement.sources, met(first, false)],
    message: "more than once",
  },
  {
    problem: "a Source by another one's Records",
    sources: [{ ...met(first, true), evidence: [at(second)] }, ...improvement.sources.slice(1)],
    message: "must cite its own Records",
  },
])("a Comparison that judges $problem is rejected", ({ sources, message }) => {
  expect(() => request.validate(answer({ ...improvement, sources }))).toThrow(message);
});

test.for([
  { part: "whatHappened", change: { whatHappened: [{ statement: "So.", evidence: ["R9"] }] } },
  {
    part: "wasItTheChange",
    change: { wasItTheChange: { explanation: "So.", evidence: [at(third), "R9"] } },
  },
])("an unknown Record in $part is rejected", ({ change }) => {
  expect(() => request.validate(answer({ ...improvement, ...change }))).toThrow(
    "Unknown Evidence reference: R9",
  );
});

/** Sources from one side of a Change, of which the first ones show what is counted. */
const side = (from: number, cameUp: number, shown: number) =>
  Array.from({ length: cameUp }, (_, index) => met(sourceId(from + index), index < shown));

function unchanged({ before, after }: Record<"before" | "after", ReturnType<typeof side>>) {
  const sources = [...before, ...after];
  const [used] = after.map(({ source }) => at(source));
  const given = comparisonRequest(
    Object.fromEntries(sources.map(({ source }) => [at(source), {}])),
    {
      before: before.map(({ source }) => source),
      after: after.map(({ source }) => source),
    },
    checked,
  );
  const evidence = used === undefined ? [] : [used];
  const difference = {
    ...improvement,
    effect: "unchanged",
    sources,
    whatHappened: [{ statement: "As many failed again.", evidence }],
    wasItTheChange: { explanation: "They read the free day and guessed anyway.", evidence },
  };
  return { difference, validate: given.request.validate };
}

test.for([
  { name: "as often", before: side(1, 3, 3), after: side(5, 3, 3) },
  { name: "nearly as often", before: side(1, 4, 3), after: side(5, 5, 4) },
  { name: "as near to it as three Sources allow", before: side(1, 9, 4), after: side(10, 3, 1) },
  {
    name: "a little less often than a half, which three can't make",
    before: side(1, 4, 2),
    after: side(5, 3, 1),
  },
  {
    name: "a little more often than a half, which three can't make",
    before: side(1, 4, 2),
    after: side(5, 3, 2),
  },
])("a Change made no difference when it happened $name after it", (sides) => {
  const { difference, validate } = unchanged(sides);

  expect(validate(answer(difference))).toEqual(answer(difference));
});

test.for([
  { name: "before", before: side(1, 2, 2), after: side(5, 3, 3) },
  { name: "after", before: side(1, 3, 3), after: side(5, 2, 2) },
])("too few Sources $name a Change can't show that it made no difference", (sides) => {
  const { difference, validate } = unchanged(sides);

  expect(() => validate(answer(difference))).toThrow("at least 3 Sources before and after");
});

test.for([
  { name: "one Source fewer", before: side(1, 4, 4), after: side(5, 4, 3) },
  {
    name: "a third of a large side, and all of a small one",
    before: side(1, 9, 3),
    after: side(10, 3, 3),
  },
  {
    name: "more than the nearest count of the small side",
    before: side(1, 9, 5),
    after: side(10, 3, 1),
  },
])("shares that differ aren't called the same: $name", (sides) => {
  const { difference, validate } = unchanged(sides);

  expect(() => validate(answer(difference))).toThrow("isn't as common after the Change as before");
});

test.for([
  { name: "disappeared", before: side(1, 9, 1), after: side(10, 3, 0) },
  { name: "first appeared", before: side(1, 3, 0), after: side(4, 9, 1) },
  { name: "never happened", before: side(1, 3, 0), after: side(4, 3, 0) },
])("something that $name isn't called unchanged", (sides) => {
  const { difference, validate } = unchanged(sides);

  expect(() => validate(answer(difference))).toThrow(
    "must happen both before and after the Change",
  );
});

test("a Change that nobody used can't be said to make no difference", () => {
  const { difference, validate } = unchanged({ before: side(1, 3, 3), after: side(5, 3, 3) });
  const wasItTheChange = { explanation: "Nobody saw it.", evidence: [] };

  expect(() => validate(answer({ ...difference, wasItTheChange }))).toThrow(
    "must cite a Record that shows the Change in use",
  );
});

test("what stayed the same is left out of what else differs", () => {
  const { difference, validate } = unchanged({ before: side(1, 3, 3), after: side(5, 3, 3) });

  expect(() => validate(answer(difference, [difference]))).toThrow(/others/);
});

test("counts leave out the Sources where the situation didn't come up", () => {
  const sides = { before: [first, second], after: [third, fourth] };
  const sources = [met(first, true), met(third, false), met(fourth, true)];

  expect(countsOf({ sources }, sides)).toEqual({
    before: { shown: 1, cameUp: 1, examined: 2 },
    after: { shown: 1, cameUp: 2, examined: 2 },
  });
});
