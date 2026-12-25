import { Effect } from "effect";
import { matchRecord, type RedactedRecord } from "../core/source.ts";

export type MatchesCredential = (text: string, feedback: boolean) => Promise<boolean>;
export const disclosureError = "Cannot check saved Records for prior disclosure.";

export function exposesCredential(saved: RedactedRecord, matches: MatchesCredential) {
  return Effect.tryPromise({
    try: () => matchesAnyField(saved, matches),
    catch: () => disclosureError,
  });
}

function matchesAnyField(saved: RedactedRecord, matches: MatchesCredential) {
  const message = ({ text }: { text: string }) => matches(text, false);
  return matchRecord(saved, {
    request: message,
    agent: message,
    action: async ({ server, tool, payloadJson }) =>
      (await matches(server, false)) || (await matches(tool, false)) || matches(payloadJson, false),
    feedback: ({ payloadJson }) => matches(payloadJson, true),
    omission: () => Promise.resolve(false),
  });
}
