import * as Schema from "effect/Schema";
import { checkCitations, Claim, Claims, nonBlankText } from "./analysis.ts";

/** Something found in imported sessions, with what the Records show apart from what Friction makes of it. */
const SessionFinding = Schema.Struct({
  title: nonBlankText,
  /** What happened in one sentence, for a list of Findings. */
  summary: nonBlankText,
  whatHappened: Claims,
  /** Where it went otherwise. */
  exceptions: Schema.Array(Claim),
  whyItMatters: nonBlankText,
  /** Nothing when the Records don't suggest a change. */
  whatMightHelp: Schema.NullOr(nonBlankText),
});
export const SessionFindings = Schema.Array(SessionFinding);
export type SessionFinding = typeof SessionFinding.Type;

const SessionsAnalysis = Schema.Struct({ findings: SessionFindings });
const strict = { onExcessProperty: "error" } as const;
const decode = Schema.decodeUnknownSync(SessionsAnalysis, strict);

const claimsIn = ({ whatHappened, exceptions }: SessionFinding) => [...whatHappened, ...exceptions];

export function sessionFindingsRequest<T extends Schema.JsonObject>(records: T) {
  function validate(value: unknown) {
    const analysis = decode(value);
    checkCitations(analysis.findings.flatMap(claimsIn), records);
    return analysis;
  }

  const { schema } = Schema.toJsonSchemaDocument(SessionsAnalysis, strict);
  return { records, request: { kind: "explain-findings", schema, validate } } as const;
}
