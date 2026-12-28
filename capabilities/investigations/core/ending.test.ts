import {
  AnalysisRejected,
  AnalystFailed,
  AnalystOutdated,
  AnalystStopped,
  AnalystTimedOut,
  AnalystUnavailable,
  type SessionFinding,
} from "@friction/analysis/core";
import * as Result from "effect/Result";
import { expect, test } from "vite-plus/test";
import { type Answer, endingOf, mayBeShutdown } from "./ending.ts";

const sent = { wasSent: true, isFrictionStopping: false };
const unsent = { wasSent: false, isFrictionStopping: false };

const analyst = "codex";
const unavailable = new AnalystUnavailable({ analyst });
const outdated = new AnalystOutdated({ analyst });
const failed = new AnalystFailed({ analyst, ending: { exit: 2 } });
const stopped = new AnalystStopped({ analyst });
const timedOut = new AnalystTimedOut({ analyst });

const finding: SessionFinding = {
  title: "Agents guess at free dates",
  summary: "Two agents guessed.",
  whatHappened: [],
  exceptions: [],
  whyItMatters: "Each guess costs a call.",
  whatMightHelp: null,
};
const improvement = {
  effect: "improvement",
  title: "Fewer agents guess",
  summary: "Nobody guessed.",
  situation: "When dates overlapped",
  sources: [],
  whatHappened: [],
  wasItTheChange: { explanation: "Probably.", evidence: [] },
} as const;
const regression = { ...improvement, effect: "regression", title: "Wrong dates" } as const;

const maybeShutdownAfter = (failure: Extract<Answer, { failure: unknown }>["failure"]) =>
  mayBeShutdown(Result.fail(failure));

test("an Investigation whose analyst answered is finished, with its Findings", () => {
  const answer = Result.succeed({ findings: [finding], result: null });

  expect(endingOf(answer, sent)).toEqual({
    kind: "ended",
    outcome: "finished",
    findings: [finding],
  });
});

test("a Comparison keeps the Finding's difference first, then the others", () => {
  const result = { finding: improvement, others: [regression] };

  expect(endingOf(Result.succeed({ findings: [], result }), sent)).toMatchObject({
    findings: [improvement, regression],
  });
});

test.for([
  [failed, "failed"],
  [stopped, "failed"],
  [new AnalysisRejected({ analyst }), "failed"],
  [timedOut, "timedOut"],
  [{ _tag: "CalledOff" }, "cancelled"],
  [{ _tag: "Fault" }, "failed"],
] as const)("without an answer, $0._tag ends it as $1, sent or not", ([failure, outcome]) => {
  const ended = { kind: "ended", outcome, findings: [] };

  expect(endingOf(Result.fail(failure), sent)).toEqual(ended);
  expect(endingOf(Result.fail(failure), unsent)).toEqual(ended);
});

test.for([unavailable, outdated])(
  "nothing remains when $_tag, unless Records were sent before",
  (failure) => {
    expect(endingOf(Result.fail(failure), unsent)).toEqual({ kind: "discarded", because: failure });
    expect(endingOf(Result.fail(failure), sent)).toMatchObject({
      kind: "ended",
      outcome: "failed",
    });
  },
);

test("an Investigation that Friction cuts short stays open, but an answer still counts", () => {
  const stopping = { wasSent: false, isFrictionStopping: true };
  const answer = Result.succeed({ findings: [finding], result: null });

  for (const failure of [{ _tag: "CalledOff" }, failed, unavailable] as const)
    expect(endingOf(Result.fail(failure), stopping)).toEqual({ kind: "leftOpen" });
  expect(endingOf(answer, stopping)).toMatchObject({ kind: "ended", outcome: "finished" });
});

test("only an analyst that broke off may have been ended by a shutdown", () => {
  expect([failed, stopped].map(maybeShutdownAfter)).toEqual([true, true]);
  expect(
    [unavailable, outdated, timedOut, { _tag: "CalledOff" } as const].map(maybeShutdownAfter),
  ).toEqual(Array(4).fill(false));
  expect(mayBeShutdown(Result.succeed({ findings: [], result: null }))).toBe(false);
});
