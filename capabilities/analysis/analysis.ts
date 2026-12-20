import { Schema } from "effect";

export type AnalysisInput = {
  readonly brief: string;
  readonly goal: string;
  readonly recordGuide: string;
  readonly records: Schema.JsonObject;
};

const nonBlankText = Schema.String.check(Schema.isPattern(/\S/));
// NonEmptyArray becomes a tuple object in the provider schema. Keep JSON arrays on the wire.
const Claim = Schema.Struct({
  statement: nonBlankText,
  evidence: Schema.Array(nonBlankText).check(Schema.isMinLength(1)),
});
const Finding = Schema.Struct({
  title: nonBlankText,
  claims: Schema.Array(Claim).check(Schema.isMinLength(1)),
});
export const Analysis = Schema.Struct({ findings: Schema.Array(Finding) });

export type AnalysisResult = typeof Analysis.Type;
export type Finding = typeof Finding.Type;
export type Claim = typeof Claim.Type;

const decodeAnalysis = Schema.decodeUnknownSync(Analysis, { onExcessProperty: "error" });

export function validateAnalysis(value: unknown, records: Schema.JsonObject) {
  const analysis = decodeAnalysis(value);
  checkEvidenceReferences(analysis, records);
  return analysis;
}

function checkEvidenceReferences(analysis: AnalysisResult, records: Schema.JsonObject) {
  for (const finding of analysis.findings) {
    for (const claim of finding.claims) {
      const unknownRecordId = claim.evidence.find(
        (id) => !Object.hasOwn(records, id) || records[id] === undefined,
      );
      if (unknownRecordId !== undefined)
        throw new Error(`Unknown Evidence reference: ${unknownRecordId}`);
    }
  }
}
