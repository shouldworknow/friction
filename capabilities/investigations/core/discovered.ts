import {
  type Difference,
  type SessionFinding,
  SessionFindings,
  SessionsComparison,
} from "@friction/analysis/core";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import { UnreadableInvestigation } from "./errors.ts";

/** What the analyst answered, to a question or for a Comparison. */
export type Discovered =
  | { readonly findings: readonly SessionFinding[] }
  | { readonly result: SessionsComparison };

/** What an Investigation saves of an answer, in order. `findingsIn` and `resultIn` read it back. */
export const savedAs = (discovered: Discovered): readonly (Difference | SessionFinding)[] =>
  "findings" in discovered
    ? discovered.findings
    : [discovered.result.finding, ...discovered.result.others];

// The cause would quote the Findings.
const readable = <S extends Schema.ConstraintDecoder<unknown>>(schema: S, saved: unknown) =>
  Result.mapError(Schema.decodeUnknownResult(schema)(saved), () => new UnreadableInvestigation());

/** What was saved of an answer to a question. */
export const findingsIn = (saved: readonly unknown[]) => readable(SessionFindings, saved);

/** What was saved for a Comparison. Nothing unless its analyst answered. */
export const resultIn = ([finding, ...others]: readonly unknown[]) =>
  finding === undefined ? Result.succeed(null) : readable(SessionsComparison, { finding, others });
