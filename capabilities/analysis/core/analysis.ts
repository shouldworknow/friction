import * as Schema from "effect/Schema";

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

const Analysis = Schema.Struct({ findings: Schema.Array(Finding) });

export type AnalysisResult = typeof Analysis.Type;
export type Finding = typeof Finding.Type;
export type Claim = typeof Claim.Type;

const strict = { onExcessProperty: "error" } as const;
const decodeAnalysis = Schema.decodeUnknownSync(Analysis, strict);

export function analysisJsonSchema() {
  return Schema.toJsonSchemaDocument(Analysis, strict).schema;
}

export function citedRecordIds(analysis: AnalysisResult) {
  const ids = new Set<string>();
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

export function validateAnalysis(value: unknown, records: Schema.JsonObject) {
  const analysis = decodeAnalysis(value);

  for (const id of citedRecordIds(analysis)) {
    if (findRecord(records, id) === undefined) throw new Error(`Unknown Evidence reference: ${id}`);
  }

  return analysis;
}
