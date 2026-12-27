import type { RedactedRecord, SourceId } from "@friction/sources/core";
import type * as Schema from "effect/Schema";
import type { AnalysisInput } from "./analysis.ts";
import { comparisonRequest, type SessionsComparison, type Sides } from "./comparison.ts";
import { sessionFindingsRequest, type SessionFinding } from "./session-findings.ts";

/** A Source that holds one coding agent's session, with each Record under the ref that cites it. */
export type ImportedSession = {
  readonly id: SourceId;
  readonly records: readonly { readonly ref: string; readonly record: RedactedRecord }[];
};

const defaultGoal =
  "Find what helped the agents and the people they worked for, and what got in their way.";

const recordGuide = [
  "Each Record ID is <session>.R<position>. Records that share the part before .R belong to one session, in the order of their positions. turn is the number of the turn within that session, and line is where the Record came from in the original transcript.",
  "kind says what a Record is. A request is what the person asked for. An agent Record is a message from the coding agent, and phase tells an intermediate message from the final answer of a turn. An action is one MCP tool call: server and tool name it, and payloadJson holds its arguments. A feedback Record is what that call returned: actionPosition is the position of its action in the same session, status says whether the call completed or failed, and payloadJson holds the result. An omission stands for a turn that was interrupted and left out.",
  "Only completed turns were imported. The agent's private reasoning, its shell commands and its file changes were not, although its messages may describe them.",
  "[REDACTED] replaces text that was masked before the session was saved, and redactions says why. truncated marks content that was cut short, and originalBytes gives its full size.",
].join(" ");

// Nothing from the Records goes here. Only what follows the brief is marked as data.
function brief(sessions: readonly ImportedSession[]) {
  return sessions.length === 1
    ? "Analyze 1 imported session of a coding agent for a developer of the software it used through MCP."
    : `Analyze ${sessions.length} imported sessions of coding agents for a developer of the software they used through MCP.`;
}

function recordsOf(sessions: readonly ImportedSession[]) {
  const records: Record<string, Schema.Json> = {};
  for (const session of sessions)
    for (const { ref, record } of session.records) records[ref] = { ...record };
  return records;
}

/** What the analyst is asked about imported sessions. They happened anyway, so they aren't Runs. */
export function sessionsAnalysis(sessions: readonly ImportedSession[], question?: string) {
  return {
    brief: brief(sessions),
    goal: question ?? defaultGoal,
    recordGuide,
    unit: { one: "session", every: "sessions" },
    ...sessionFindingsRequest(recordsOf(sessions)),
  } satisfies AnalysisInput<{ findings: readonly SessionFinding[] }>;
}

/** What a developer changed, and the Finding they hoped to do something about. */
export type Checked = { readonly finding: SessionFinding; readonly change: string };

const idsOf = (sessions: readonly ImportedSession[]) => sessions.map(({ id }) => id);

/** What the analyst is asked about sessions from before and after a Change. */
export function sessionsComparison(
  { before, after }: Sides<ImportedSession>,
  { finding, change }: Checked,
) {
  const sides = { before: idsOf(before), after: idsOf(after) };

  return {
    brief: `Compare ${before.length} imported sessions of coding agents from before a change with ${after.length} from after it, for the developer who made the change to the software the agents used through MCP.`,
    goal: "Find out what the change did to the Finding it was meant to address, and what else got better or worse with it.",
    recordGuide,
    unit: { one: "session", every: "sessions" },
    context: { "change.json": { change, finding, ...sides } },
    ...comparisonRequest(recordsOf([...before, ...after]), sides),
  } satisfies AnalysisInput<SessionsComparison>;
}
