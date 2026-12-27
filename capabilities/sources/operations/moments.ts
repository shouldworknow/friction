import { Predicate } from "effect";
import { parse } from "jsonc-parser";
import { shorten } from "../core/characters.ts";
import type { Moment } from "../core/moment.ts";
import { truncatedStart } from "../core/payload.ts";
import { matchRecord, type RedactedRecord, type TimelineRecord } from "../core/source.ts";
import { joinedText } from "./disclosure.ts";

const messageLength = 600;
const errorLength = 240;
const titleLength = 120;

type Feedback = Extract<TimelineRecord, { kind: "feedback" }>;
type FailedFeedback = Extract<Feedback, { status: "failed" }>;

const oneLine = (text: string) => text.replaceAll(/\s+/g, " ").trim();

/** The start of a request, on one line, to recognize its session by. */
export const titleFrom = (request: string) => shorten(oneLine(request), titleLength) || null;

/**
 * What happened in a session, in order: its messages, its calls and the turns left out. A call covers
 * its Action and its Feedback. `records` holds the whole session, from its first Record.
 */
export function moments(records: readonly TimelineRecord[]) {
  const answers = new Map<number, { position: number; feedback: Feedback }>();
  for (const [index, record] of records.entries()) {
    if (record.kind === "feedback")
      answers.set(record.actionPosition, { position: index + 1, feedback: record });
  }

  return records.flatMap((record, index): Moment[] => {
    const position = index + 1;
    const moment = { position, at: record.timestamp ?? null, hidden: hiddenIn(record) };
    if (record.kind === "feedback") return [];
    if (record.kind === "omission") return [{ ...moment, kind: record.kind }];
    if (record.kind !== "action") return [{ ...moment, kind: record.kind, ...message(record) }];

    const answer = answers.get(position);
    if (!answer) throw new Error("Missing Feedback for an Action.");
    const { feedback } = answer;
    return [
      {
        ...moment,
        kind: "call",
        hidden: moment.hidden + hiddenIn(feedback),
        server: record.server,
        tool: record.tool,
        failed: feedback.status === "failed",
        error: feedback.status === "failed" ? errorIn(feedback) : null,
        feedbackPosition: answer.position,
      },
    ];
  });
}

// A Record keeps each reason once, so this is the least that Friction hid.
function hiddenIn({ redactions = [] }: TimelineRecord) {
  return redactions.filter(({ category }) => category === "credential").length;
}

function message({ text, truncated }: { text: string; truncated?: true }) {
  return {
    text: shorten(text, messageLength),
    shortened: truncated === true || text.length > messageLength,
  };
}

function errorIn(feedback: FailedFeedback) {
  const answer = oneLine(joinedText(feedback)) || oneLine(errorMessage(feedback));
  return answer ? shorten(answer, errorLength) : null;
}

function errorMessage(feedback: FailedFeedback) {
  const payload: unknown = parse(truncatedStart(feedback)?.text ?? feedback.payloadJson);
  if (!Predicate.isObject(payload)) return "";
  const error = Predicate.isObject(payload["error"]) ? payload["error"] : payload;
  return typeof error["message"] === "string" ? error["message"] : "";
}

const text = (content: string) => ({ format: "text" as const, content });

// What's left of a payload that was cut off is no longer JSON.
function callContent(call: { payloadJson: string; truncated?: true }) {
  const start = truncatedStart(call);
  return start ? text(start.text) : { format: "json" as const, content: call.payloadJson };
}

/** Everything a Record holds, for a person to read. */
export function readableContent(position: number, record: RedactedRecord) {
  const content = matchRecord(record, {
    request: (request) => text(request.text),
    agent: (agent) => text(agent.text),
    action: callContent,
    feedback: callContent,
    omission: ({ reason }) => text(reason),
  });
  return { position, kind: record.kind, ...content, truncated: record.truncated ?? false };
}
