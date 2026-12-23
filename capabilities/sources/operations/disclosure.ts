import type { RedactedRecord } from "../core/source.ts";

export type MatchesCredential = (text: string, feedback: boolean) => Promise<boolean>;
export const disclosureError = "Cannot check saved Records for prior disclosure.";

export async function possibleDisclosure(saved: RedactedRecord, matches: MatchesCredential) {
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
