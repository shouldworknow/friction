import * as Schema from "effect/Schema";
import { checkCitations, Claim, Claims, nonBlankText } from "./analysis.ts";
import {
  analysisRequest,
  describeParts,
  examining,
  length,
  noQuota,
  onlyJson,
  ranking,
  sessions,
} from "./request.ts";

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

const explaining = {
  unit: sessions,
  approach: examining(sessions),
  answer: `Keep what the Records show apart from what you make of it. For each Finding:
${describeParts<SessionFinding>({
  title: "what happened, in a short line that a developer understands without reading further.",
  summary: "one sentence with the figures that matter, such as how many sessions it happened in.",
  whatHappened:
    "Claims about what the Records show and what the agents reported. Leave out causes, consequences and motives that no Record states. Cite only sessions where it happened.",
  exceptions:
    "Claims about sessions that went otherwise and what was different, such as an agent that took a shorter route. Leave it empty when there are none.",
  whyItMatters:
    "the consequence for the agents and the people they worked for, and for the developer of the software. Keep it in proportion to what happened, and say what the Records leave open.",
  whatMightHelp:
    "one specific change the developer could try, or what to keep when something works. Offer it as a suggestion. Use null when the Records don't suggest one.",
})}

${onlyJson} ${ranking} ${length} ${noQuota}`,
  check: {
    additions:
      "Do not add Findings. Add a Claim only for an exception that the draft missed, as described below.",
    parts:
      "Then check the other parts of each Finding. Its title and summary say no more than its Claims. Move a Claim to exceptions if it is about sessions that went otherwise, and back if it isn't. If the Records show an exception that narrows a Claim, put it there as a cited Claim of its own, even if the draft missed it. Take causes, consequences and motives that no Record states out of the Claims. Narrow whyItMatters where it claims more than the Records allow, and set whatMightHelp to null where they suggest neither a change nor something to keep.",
  },
};

const claimsIn = ({ whatHappened, exceptions }: SessionFinding) => [...whatHappened, ...exceptions];

export function sessionFindingsRequest<T extends Schema.JsonObject>(records: T) {
  const request = analysisRequest(SessionsAnalysis, explaining, ({ findings }) =>
    checkCitations(findings.flatMap(claimsIn), records),
  );
  return { records, request };
}
