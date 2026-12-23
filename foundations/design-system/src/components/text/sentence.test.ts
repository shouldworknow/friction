import { expect, test } from "vite-plus/test";

import { inSentence } from "./sentence.ts";

test.each([
  ["Strength", "strength"],
  ["Run status", "run status"],
  ["Follow-up", "follow-up"],
  ["URL", "URL"],
  ["GitHub repository", "GitHub repository"],
  ["JavaScript error", "JavaScript error"],
  ["strength", "strength"],
  ["", ""],
])("%j reads as %j within a sentence", (label, expected) => {
  expect(inSentence(label)).toBe(expected);
});
