import type {
  AnalysisRejected,
  AnalystFailed,
  AnalystOutdated,
  AnalystStopped,
  AnalystTimedOut,
  AnalystUnavailable,
  Difference,
  SessionFinding,
  SessionsComparison,
} from "@friction/analysis/core";
import * as Result from "effect/Result";
import type { InvestigationCancelled } from "./errors.ts";
import type { Outcome } from "./investigation.ts";

/** Why an analyst can't start at all. */
export type NeverStarted = AnalystOutdated | AnalystUnavailable;
export type AnalystError =
  | NeverStarted
  | AnalysisRejected
  | AnalystFailed
  | AnalystStopped
  | AnalystTimedOut;

/** What the analyst answered, to a question or for a Comparison. */
export type Discovered =
  | { readonly findings: readonly SessionFinding[] }
  | { readonly result: SessionsComparison };

/**
 * What came of asking the analyst. Someone can cancel the Investigation. It's called off when
 * nobody waits for it any more and when Friction stops. A fault is a bug in Friction.
 */
export type Answer = Result.Result<Discovered, Unanswered>;
type Unanswered = AnalystError | InvestigationCancelled | { readonly _tag: "CalledOff" | "Fault" };

/** What becomes of an Investigation once its analyst is done. */
export type Ending =
  /** Nothing remains of it, because its analyst never started. */
  | { readonly kind: "discarded"; readonly because: NeverStarted }
  /** It stays without an outcome, which shows that it was interrupted. */
  | { readonly kind: "leftOpen" }
  | {
      readonly kind: "ended";
      readonly outcome: Outcome;
      readonly findings: readonly (Difference | SessionFinding)[];
    };

const withoutAnswer = {
  AnalysisRejected: "failed",
  AnalystFailed: "failed",
  AnalystOutdated: "failed",
  AnalystStopped: "failed",
  AnalystTimedOut: "timedOut",
  AnalystUnavailable: "failed",
  CalledOff: "cancelled",
  Fault: "failed",
  InvestigationCancelled: "cancelled",
} as const satisfies Record<Unanswered["_tag"], Outcome>;

/** A Comparison saves the Finding's difference first, and what else differs after it. */
const savedAs = (discovered: Discovered) =>
  "findings" in discovered
    ? discovered.findings
    : [discovered.result.finding, ...discovered.result.others];

/** Decides how an Investigation ends. `wasSent` says whether its analyst was given any Records. */
export function endingOf(
  answer: Answer,
  { wasSent, isFrictionStopping }: { wasSent: boolean; isFrictionStopping: boolean },
): Ending {
  if (Result.isSuccess(answer)) {
    return { kind: "ended", outcome: "finished", findings: savedAs(answer.success) };
  }
  if (isFrictionStopping) return { kind: "leftOpen" };

  const { failure } = answer;
  const tag = failure["_tag"];
  if (!wasSent && (tag === "AnalystOutdated" || tag === "AnalystUnavailable"))
    return { kind: "discarded", because: failure };
  return { kind: "ended", outcome: withoutAnswer[tag], findings: [] };
}

/** Whether a system that shuts down may have ended the analyst, which stops Friction as well. */
export function mayBeShutdown(answer: Answer) {
  if (Result.isSuccess(answer)) return false;
  const tag = answer.failure["_tag"];
  return tag === "AnalystStopped" || tag === "AnalystFailed";
}
