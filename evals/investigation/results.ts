import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { SessionFindings } from "@friction/analysis/core";
import { Schema } from "effect";
import { conditions, inspections, type Condition } from "./conditions.ts";

const Manifest = Schema.Struct({ repeats: Schema.Literals([1, 2, 3]) });

const SavedChecklist = Schema.Struct({
  facts: Schema.Array(Schema.Struct({ label: Schema.String, anyOf: Schema.Array(Schema.String) })),
  sources: Schema.Array(
    Schema.Struct({ label: Schema.String, sourceIds: Schema.Array(Schema.String) }),
  ),
});
export type SavedChecklist = typeof SavedChecklist.Type;

const SavedCase = Schema.Struct({
  question: Schema.String,
  expectations: Schema.Array(Schema.String),
  checklist: Schema.optionalKey(SavedChecklist),
  records: Schema.NonEmptyArray(
    Schema.StructWithRest(Schema.Struct({ ref: Schema.String }), [
      Schema.Record(Schema.String, Schema.Json),
    ]),
  ),
});
export type SavedCase = typeof SavedCase.Type;

export const TokenUsage = Schema.Struct({
  input_tokens: Schema.Int,
  output_tokens: Schema.Int,
  cached_input_tokens: Schema.optionalKey(Schema.Int),
});

const Answer = Schema.String.check(Schema.isNonEmpty());

const InspectedTrial = Schema.Struct({
  condition: Schema.Literals(inspections),
  answer: Answer,
  usage: TokenUsage,
  elapsedMs: Schema.Int,
  calls: Schema.Array(
    Schema.Struct({ tool: Schema.String, status: Schema.String, arguments: Schema.Json }),
  ),
});
export type InspectedTrial = typeof InspectedTrial.Type;

// The analyze command returns Findings alone, so the analyst's usage and commands are unknown.
const AnalyzedTrial = Schema.Struct({
  condition: Schema.Literal("analyze"),
  answer: Answer,
  elapsedMs: Schema.Int,
  sent: Schema.Struct({
    analyst: Schema.Literals(["codex", "claude"]),
    question: Schema.String,
    sources: Schema.Array(Schema.String),
  }),
  examined: Schema.Struct({ sources: Schema.Int, records: Schema.Int }),
  findings: SessionFindings,
});

const AnsweredTrial = Schema.Union([InspectedTrial, AnalyzedTrial]);
export type AnsweredTrial = typeof AnsweredTrial.Type;

const TimedOutTrial = Schema.Struct({
  condition: Schema.Literals(conditions),
  elapsedMs: Schema.Int,
  timedOut: Schema.Literal(true),
});

const SavedTrial = Schema.Union([InspectedTrial, AnalyzedTrial, TimedOutTrial]);
export type SavedTrial = typeof SavedTrial.Type;

export function saveResult(dir: string, name: string, value: unknown) {
  const json = JSON.stringify(value, null, 2);
  writeFileSync(join(dir, `${name}.json`), `${json}\n`, { flag: "wx", mode: 0o600 });
}

export function readResult(dir: string, name: string): unknown {
  return JSON.parse(readFileSync(join(dir, `${name}.json`), "utf8"));
}

export function readRepeats(dir: string) {
  return Schema.decodeUnknownSync(Manifest)(readResult(dir, "manifest")).repeats;
}

export function readCase(dir: string, caseId: string) {
  return Schema.decodeUnknownSync(SavedCase)(readResult(dir, caseId));
}

export function trialName(caseId: string, repeat: number, condition: Condition) {
  return `${caseId}-${repeat}-${condition}`;
}

export function readTrialGroup(dir: string, caseId: string, repeat: number) {
  return conditions.map((condition) => {
    const saved = readResult(dir, trialName(caseId, repeat, condition));
    const trial = Schema.decodeUnknownSync(SavedTrial)(saved);
    if (trial.condition !== condition) throw new Error("Mislabeled trial.");
    return trial;
  });
}
