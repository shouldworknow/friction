import type { SessionFinding, SessionsComparison } from "@friction/analysis/core";
import { SourceId } from "@friction/sources/core";
import * as Result from "effect/Result";
import { assert, expect, test } from "vite-plus/test";
import { type Discovered, findingsIn, resultIn, savedAs } from "./discovered.ts";
import { UnreadableInvestigation } from "./errors.ts";

const source = SourceId.make("src_019ae9bb-c725-43fc-9d79-eab51264b180");
const claim = { statement: "It guessed.", evidence: [`${source}.R3`] };
const finding: SessionFinding = {
  title: "Agents guess at free dates",
  summary: "Two agents guessed.",
  whatHappened: [claim],
  exceptions: [],
  whyItMatters: "Each guess costs a call.",
  whatMightHelp: null,
};
const about = {
  title: "Fewer agents guess",
  summary: "One guessed, down from two.",
  situation: "When dates overlapped",
  sources: [{ source, shown: true, note: "Guessed twice", evidence: [`${source}.R3`] }],
  whatHappened: [claim],
  wasItTheChange: { explanation: "Probably.", evidence: [] },
};
const unclear = { ...about, effect: "unclear", whatWouldSettleIt: "Plan another cycle." } as const;
const improvement = { ...about, effect: "improvement" } as const;
const regression = { ...about, effect: "regression", title: "Wrong dates" } as const;
const another = { ...improvement, title: "Shorter plans" };

/** What comes back of an answer that was saved, each part of it as JSON. */
const saved = (discovered: Discovered) =>
  savedAs(discovered).map((part): unknown => JSON.parse(JSON.stringify(part)));

test("Findings read back as they were saved", () => {
  const findings = [finding, { ...finding, title: "Agents look first" }];

  expect(findingsIn(saved({ findings }))).toEqual(Result.succeed(findings));
  expect(findingsIn(saved({ findings: [] }))).toEqual(Result.succeed([]));
});

test.for<{ others: string; result: SessionsComparison }>([
  { others: "nothing else", result: { finding: unclear, others: [] } },
  // Any of these could be the Finding's difference, so only their order tells them apart.
  { others: "other differences", result: { finding: improvement, others: [regression, another] } },
])("a Comparison's result with $others reads back as it was saved", ({ result }) => {
  expect(resultIn(saved({ result }))).toEqual(Result.succeed(result));
});

test("a Comparison without an answer has no result", () => {
  expect(resultIn([])).toEqual(Result.succeed(null));
});

test.for<{ saved: string; read: Result.Result<unknown, UnreadableInvestigation> }>([
  { saved: "a Finding", read: findingsIn([{ title: "Agents guess" }]) },
  { saved: "a result", read: resultIn([{ title: "Agents guess" }]) },
  { saved: "another difference", read: resultIn([improvement, { title: "Agents guess" }]) },
])("$saved in a form that Friction doesn't know is unreadable, without quoting it", ({ read }) => {
  assert(Result.isFailure(read));

  expect(read.failure).toBeInstanceOf(UnreadableInvestigation);
  expect(read.failure.cause).toBeUndefined();
  expect(JSON.stringify(read.failure)).not.toContain("guess");
});
