import * as Schema from "effect/Schema";
import type { AnalysisRequest } from "./request.ts";

export type AnalysisInput<Analysis> = {
  readonly brief: string;
  readonly goal: string;
  readonly recordGuide: string;
  readonly records: Schema.JsonObject;
  /** What else the analyst reads, by file name. Data like the Records, but never Evidence. */
  readonly context?: Readonly<Record<string, Schema.Json>>;
  readonly request: AnalysisRequest<Analysis>;
};

export const nonBlankText = Schema.String.check(Schema.isPattern(/\S/));

// NonEmptyArray becomes a tuple object in the provider schema. Keep JSON arrays on the wire.
export const Claim = Schema.Struct({
  statement: nonBlankText,
  evidence: Schema.Array(nonBlankText).check(Schema.isMinLength(1)),
});

export const Claims = Schema.Array(Claim).check(Schema.isMinLength(1));
export type Claim = typeof Claim.Type;

export function checkCitations(claims: readonly Claim[], records: Schema.JsonObject) {
  for (const id of new Set(claims.flatMap((claim) => claim.evidence))) {
    if (!Object.hasOwn(records, id)) throw new Error(`Unknown Evidence reference: ${id}`);
  }
}
