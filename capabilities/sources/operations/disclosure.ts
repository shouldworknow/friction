import { Effect, Predicate } from "effect";
import { parse } from "jsonc-parser";
import { textBlocks, truncatedStart } from "../core/payload.ts";
import type { RedactedRecord } from "../core/source.ts";

export type MatchesCredential = (text: string) => Promise<boolean>;
export const disclosureError = "Cannot check saved Records for prior disclosure.";

export function exposesCredential(saved: RedactedRecord, matches: MatchesCredential) {
  return Effect.tryPromise({
    try: () => matchesAnyField(saved, matches),
    catch: () => disclosureError,
  });
}

async function matchesAnyField(saved: RedactedRecord, matches: MatchesCredential) {
  switch (saved.kind) {
    case "request":
    case "agent":
      return matches(saved.text);
    case "action":
      return (
        (await matches(saved.server)) || (await matches(saved.tool)) || matches(saved.payloadJson)
      );
    case "feedback":
      // A credential can also run from one text block to the next.
      return (await matches(saved.payloadJson)) || matches(joinedText(saved));
    case "omission":
      return false;
  }
  throw new Error("Unsupported Record");
}

/** What the text blocks of saved Feedback say together, since text can run from one to the next. */
export function joinedText(feedback: { payloadJson: string; truncated?: true }) {
  // This parser reads what it can of a payload that was cut off.
  const payload: unknown = parse(truncatedStart(feedback)?.text ?? feedback.payloadJson);
  const hasError = Predicate.isObject(payload) && !("content" in payload);
  const blocks = textBlocks(hasError ? payload["result"] : payload);
  return blocks.map(({ text }) => text).join("\n");
}
