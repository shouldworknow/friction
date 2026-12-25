import { Effect, Predicate } from "effect";
import { parse } from "jsonc-parser";
import { textBlocks, truncatedStart } from "../core/payload.ts";
import { matchRecord, type RedactedRecord } from "../core/source.ts";

export type MatchesCredential = (text: string) => Promise<boolean>;
export const disclosureError = "Cannot check saved Records for prior disclosure.";

export function exposesCredential(saved: RedactedRecord, matches: MatchesCredential) {
  return Effect.tryPromise({
    try: () => matchesAnyField(saved, matches),
    catch: () => disclosureError,
  });
}

function matchesAnyField(saved: RedactedRecord, matches: MatchesCredential) {
  const message = ({ text }: { text: string }) => matches(text);
  return matchRecord(saved, {
    request: message,
    agent: message,
    action: async ({ server, tool, payloadJson }) =>
      (await matches(server)) || (await matches(tool)) || matches(payloadJson),
    // A credential can also run from one text block to the next.
    feedback: async (feedback) =>
      (await matches(feedback.payloadJson)) || matches(joinedText(feedback)),
    omission: () => Promise.resolve(false),
  });
}

/** What the text blocks of saved Feedback say together, since text can run from one to the next. */
export function joinedText(feedback: { payloadJson: string; truncated?: true }) {
  // This parser reads what it can of a payload that was cut off.
  const payload: unknown = parse(truncatedStart(feedback)?.text ?? feedback.payloadJson);
  const hasError = Predicate.isObject(payload) && !("content" in payload);
  const blocks = textBlocks(hasError ? payload["result"] : payload);
  return blocks.map(({ text }) => text).join("\n");
}
