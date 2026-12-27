import * as Schema from "effect/Schema";

export type AnalysisInput<Analysis = AnalysisResult> = {
  readonly brief: string;
  readonly goal: string;
  readonly recordGuide: string;
  /** What the Records are grouped into. Runs, unless they came another way. */
  readonly unit?: { readonly one: string; readonly every: string };
  readonly records: Schema.JsonObject;
  /** What else the analyst reads, by file name. Data like the Records, but never Evidence. */
  readonly context?: Readonly<Record<string, Schema.Json>>;
  readonly request: {
    readonly kind: "discover-findings" | "assess-change" | "explain-findings" | "compare-sessions";
    readonly schema: object;
    readonly validate: (value: unknown) => Analysis;
  };
};

export const nonBlankText = Schema.String.check(Schema.isPattern(/\S/));

// NonEmptyArray becomes a tuple object in the provider schema. Keep JSON arrays on the wire.
export const Claim = Schema.Struct({
  statement: nonBlankText,
  evidence: Schema.Array(nonBlankText).check(Schema.isMinLength(1)),
});

export const Claims = Schema.Array(Claim).check(Schema.isMinLength(1));
const Finding = Schema.Struct({ title: nonBlankText, claims: Claims });
const Findings = Schema.Array(Finding);

const Analysis = Schema.Struct({ findings: Findings });
const ChangeAssessment = Schema.Struct({
  assessment: Claims,
  recommendation: Schema.NullOr(Claim),
  findings: Findings,
});

type ChangeAssessment = typeof ChangeAssessment.Type;
export type AnalysisResult = typeof Analysis.Type | ChangeAssessment;
export type Finding = typeof Finding.Type;
export type Claim = typeof Claim.Type;

const strict = { onExcessProperty: "error" } as const;
const decodeAnalysis = Schema.decodeUnknownSync(Analysis, strict);
const decodeAssessment = Schema.decodeUnknownSync(ChangeAssessment, strict);

// Analyses are saved exactly as the model returned them, so they carry no tag.
export function assessesChange(analysis: AnalysisResult): analysis is ChangeAssessment {
  return "assessment" in analysis;
}

function claimsIn(analysis: AnalysisResult) {
  const findings = analysis.findings.flatMap((finding) => finding.claims);
  if (!assessesChange(analysis)) return findings;

  const { assessment, recommendation } = analysis;
  return [...assessment, ...findings, ...(recommendation ? [recommendation] : [])];
}

const cited = (claims: readonly Claim[]) => new Set(claims.flatMap((claim) => claim.evidence));

export const citedRecordIds = (analysis: AnalysisResult) => cited(claimsIn(analysis));

export function findRecord(records: Schema.JsonObject, id: string) {
  return Object.hasOwn(records, id) ? records[id] : undefined;
}

export function checkCitations(claims: readonly Claim[], records: Schema.JsonObject) {
  for (const id of cited(claims)) {
    if (findRecord(records, id) === undefined) throw new Error(`Unknown Evidence reference: ${id}`);
  }
}

export function validateAnalysis(value: unknown, records: Schema.JsonObject) {
  const analysis = decodeAnalysis(value);
  checkCitations(claimsIn(analysis), records);
  return analysis;
}

function cites(claim: Claim, recordIds: ReadonlySet<string>) {
  return claim.evidence.some((id) => recordIds.has(id));
}

export function changeAssessmentRequest(baseline: Schema.JsonObject, after: Schema.JsonObject) {
  const baselineIds = new Set(Object.keys(baseline));
  const afterIds = new Set(Object.keys(after));
  if ([...baselineIds].some((id) => afterIds.has(id))) {
    throw new Error("Each Record ID must identify a single Investigation.");
  }

  const records = Object.fromEntries([...Object.entries(baseline), ...Object.entries(after)]);

  function validate(value: unknown) {
    const analysis = decodeAssessment(value);
    checkCitations(claimsIn(analysis), records);

    for (const [index, claim] of analysis.assessment.entries()) {
      if (!cites(claim, baselineIds) || !cites(claim, afterIds)) {
        throw new Error(`Assessment Claim ${index + 1} must cite both Investigations.`);
      }
    }

    return analysis;
  }

  return {
    records,
    request: {
      kind: "assess-change",
      schema: Schema.toJsonSchemaDocument(ChangeAssessment, strict).schema,
      validate,
    },
  } as const;
}

export function findingsRequest<T extends Schema.JsonObject>(records: T) {
  return {
    records,
    request: {
      kind: "discover-findings",
      schema: Schema.toJsonSchemaDocument(Analysis, strict).schema,
      validate: (value: unknown) => validateAnalysis(value, records),
    },
  } as const;
}
