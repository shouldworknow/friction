import { Effect } from "effect";
import type { RedactedRecord } from "../core/source.ts";

export type MatchesCredential = (text: string, feedback: boolean) => Promise<boolean>;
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
      return matches(saved.text, false);
    case "action":
      return (
        (await matches(saved.server, false)) ||
        (await matches(saved.tool, false)) ||
        matches(saved.payloadJson, false)
      );
    case "feedback":
      return matches(saved.payloadJson, true);
    case "omission":
      return false;
  }
  throw new Error("Unsupported Record");
}
