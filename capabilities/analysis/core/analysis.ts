import * as Schema from "effect/Schema";
import {
  analysisRequest,
  examining,
  length,
  noQuota,
  onlyJson,
  ranking,
  runs,
  type AnalysisRequest,
} from "./request.ts";

export type AnalysisInput<Analysis = AnalysisResult> = {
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

/** How to study Runs, whether or not a Change came between them. */
const studyingRuns = {
  unit: runs,
  approach: examining(runs),
  check: { additions: "Do not add Findings or Claims." },
};
const presenting = `${ranking} Explain significance within the Claims. ${length} ${noQuota}`;

const analysisForm: typeof Analysis.Type = {
  findings: [{ title: "...", claims: [{ statement: "...", evidence: ["..."] }] }],
};

const discovering = {
  ...studyingRuns,
  answer: `Return only JSON in the form ${JSON.stringify(analysisForm)}. ${presenting}`,
};

export function findingsRequest<T extends Schema.JsonObject>(records: T) {
  const request = analysisRequest(Analysis, discovering, (analysis) =>
    checkCitations(claimsIn(analysis), records),
  );
  return { records, request };
}

export function validateAnalysis(value: unknown, records: Schema.JsonObject) {
  return findingsRequest(records).request.validate(value);
}

const assessing = {
  ...studyingRuns,
  answer: `Separate the assessment into one or more specific comparative Claims. Cite both Investigations for each assessment Claim and each comparative Claim in the Findings. Return a cited recommendation when warranted, otherwise null. ${onlyJson} ${presenting}`,
};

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

  const request = analysisRequest(ChangeAssessment, assessing, (analysis) => {
    checkCitations(claimsIn(analysis), records);

    for (const [index, claim] of analysis.assessment.entries()) {
      if (!cites(claim, baselineIds) || !cites(claim, afterIds)) {
        throw new Error(`Assessment Claim ${index + 1} must cite both Investigations.`);
      }
    }
  });

  return { records, request };
}
