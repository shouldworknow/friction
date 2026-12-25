import { expect, test } from "vite-plus/test";
import { findingsRequest } from "./index.ts";
import { analystPrompt } from "./analyst-prompt.ts";

const records = { request: "Save a note", reply: "Note saved" };
const input = {
  brief: "Study note taking.",
  goal: "Can people verify a save?",
  recordGuide: "reply is the full response.",
  ...findingsRequest(records),
};

test("the prompt uses only the supplied context and Records", () => {
  const prompt = analystPrompt(input);
  expect(prompt).toContain("Study note taking.");
  expect(prompt).toContain("Can people verify a save?");
  expect(prompt).toContain("reply is the full response.");
  expect(prompt).toContain("records.json");
  expect(prompt).not.toContain(JSON.stringify(records));
});

test("a Claim about every Run needs a citation from each of them", () => {
  expect(analystPrompt(input)).toContain(
    "cite a Record from each Run that establishes it, not an example",
  );
});
