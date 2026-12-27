import { SourceId } from "@friction/sources/core";
import { expect, test } from "vite-plus/test";
import { comparisonRequest, countsOf, type Difference } from "./comparison.ts";

const sourceId = (digit: number) =>
  SourceId.make(`src_00000000-0000-4000-8000-00000000000${digit}`);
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
const { request } = comparisonRequest(records, { before: [first, second], after: [third, fourth] });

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

test("counts leave out the Sources where the situation didn't come up", () => {
  const sides = { before: [first, second], after: [third, fourth] };
  const sources = [met(first, true), met(third, false), met(fourth, true)];

  expect(countsOf({ sources }, sides)).toEqual({
    before: { shown: 1, cameUp: 1, examined: 2 },
    after: { shown: 1, cameUp: 2, examined: 2 },
  });
});
