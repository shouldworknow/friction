import { Effect } from "effect";
import { UncheckedDisclosure } from "../core/errors.ts";
import { matchRecord, type RedactedRecord } from "../core/source.ts";
import { joinedText } from "./feedback.ts";

export type MatchesCredential = (text: string) => Promise<boolean>;

export function exposesCredential(saved: RedactedRecord, matches: MatchesCredential) {
  return Effect.tryPromise({
    try: () => matchesAnyField(saved, matches),
    catch: () => new UncheckedDisclosure(),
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
