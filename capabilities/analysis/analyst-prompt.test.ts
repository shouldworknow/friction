import { expect, test } from "vite-plus/test";
import { discoverFindings } from "./index.ts";
import { analystPrompt } from "./analyst-prompt.ts";

const records = { request: "Save a note", reply: "Note saved" };

test("the prompt uses only the supplied context and Records", () => {
  const prompt = analystPrompt({
    brief: "Study note taking.",
    goal: "Can people verify a save?",
    recordGuide: "reply is the full response.",
    ...discoverFindings(records),
  });
  expect(prompt).toContain("Study note taking.");
  expect(prompt).toContain("Can people verify a save?");
  expect(prompt).toContain("reply is the full response.");
  expect(prompt).toContain("records.json");
  expect(prompt).not.toContain(JSON.stringify(records));
});
