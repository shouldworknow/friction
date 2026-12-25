import { expect, test } from "vite-plus/test";
import { failedPayload, truncatedPayload } from "../core/payload.ts";
import { joinedText } from "./disclosure.ts";

const block = (text: string, type = "text") => ({ type, text });
const result = JSON.stringify({ content: [block("alpha"), block("beta", "Text")] });
const failed = failedPayload(result, '{"message":"Failed"}');

test.for([
  { feedback: "a result", payloadJson: result },
  { feedback: "a result and an error", payloadJson: failed },
])("the text blocks of Feedback with $feedback are joined", ({ payloadJson }) => {
  expect(joinedText({ payloadJson })).toBe("alpha\nbeta");
});

test.for([
  { feedback: "a result", payloadJson: result },
  { feedback: "a result and an error", payloadJson: failed },
])("the text blocks of truncated Feedback with $feedback are joined", ({ payloadJson }) => {
  const start = payloadJson.slice(0, payloadJson.indexOf("beta") + 3);
  const truncated = truncatedPayload(start.replace("alpha", 'an \\"alpha'));

  expect(joinedText({ payloadJson: truncated, truncated: true })).toBe('an "alpha\nbet');
});

test.for([
  { content: "only structured content", payloadJson: '{"structuredContent":{"a":1}}' },
  {
    content: "no text",
    payloadJson: JSON.stringify({ content: [null, block("a", "image"), { type: "text" }] }),
  },
  { content: "an error", payloadJson: '{"message":"Failed"}' },
])("Feedback with $content has no text to join", ({ payloadJson }) => {
  expect(joinedText({ payloadJson })).toBe("");
});
