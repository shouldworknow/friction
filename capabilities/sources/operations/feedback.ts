import { parse } from "jsonc-parser";
import { feedbackParts, type Payload, textBlocks, truncatedStart } from "../core/payload.ts";

// This parser reads what it can of a payload that was cut off.
const partsOf = (feedback: Payload) =>
  feedbackParts(parse(truncatedStart(feedback)?.text ?? feedback.payloadJson));

/** What the text blocks of saved Feedback say together, since text can run from one to the next. */
export function joinedText(feedback: Payload) {
  const blocks = textBlocks(partsOf(feedback).result);
  return blocks.map(({ text }) => text).join("\n");
}

/** The message of the error in saved Feedback, or nothing. */
export function errorMessage(feedback: Payload) {
  const message = partsOf(feedback).error?.["message"];
  return typeof message === "string" ? message : "";
}
