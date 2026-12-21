import { Schema } from "effect";

export type AnalysisInput = {
  /** Record ID prefixes that a Change assessment must cite. */
  readonly assessmentSources?: readonly [string, string];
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

const Analysis = Schema.Struct({ findings: Schema.Array(Finding) });

const ChangeAssessment = Schema.Struct({
  assessment: Claim,
  recommendation: Schema.NullOr(Claim),
  findings: Schema.Array(Finding),
});

export type AnalysisResult = typeof Analysis.Type | typeof ChangeAssessment.Type;
export type Finding = typeof Finding.Type;
export type Claim = typeof Claim.Type;

const strict = { onExcessProperty: "error" } as const;
const decodeAnalysis = Schema.decodeUnknownSync(Analysis, strict);
const decodeAssessment = Schema.decodeUnknownSync(ChangeAssessment, strict);

export function analysisJsonSchema(assessmentSources?: AnalysisInput["assessmentSources"]) {
  if (assessmentSources) return Schema.toJsonSchemaDocument(ChangeAssessment, strict).schema;
  return Schema.toJsonSchemaDocument(Analysis, strict).schema;
}

export function citedRecordIds(analysis: AnalysisResult) {
  const ids = new Set<string>();
  if ("assessment" in analysis) {
    for (const id of analysis.assessment.evidence) ids.add(id);
    for (const id of analysis.recommendation?.evidence ?? []) ids.add(id);
  }
  for (const finding of analysis.findings) {
    for (const claim of finding.claims) {
      for (const id of claim.evidence) ids.add(id);
    }
  }
  return ids;
}

export function findRecord(records: Schema.JsonObject, id: string) {
  return Object.hasOwn(records, id) ? records[id] : undefined;
}

export function validateAnalysis(
  value: unknown,
  records: Schema.JsonObject,
  assessmentSources?: AnalysisInput["assessmentSources"],
) {
  const analysis = assessmentSources ? assess(value, assessmentSources) : decodeAnalysis(value);

  for (const id of citedRecordIds(analysis)) {
    if (findRecord(records, id) === undefined) throw new Error(`Unknown Evidence reference: ${id}`);
  }

  return analysis;
}

function assess(value: unknown, sources: readonly string[]) {
  const analysis = decodeAssessment(value);
  for (const prefix of sources) {
    if (!analysis.assessment.evidence.some((id) => id.startsWith(prefix))) {
      throw new Error("The assessment must cite both Investigations.");
    }
  }
  return analysis;
}
