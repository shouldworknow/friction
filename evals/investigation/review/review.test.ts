import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import { conditions } from "../conditions.ts";
import { saveResult, trialName } from "../results.ts";
import { prepare } from "./review.ts";

test("an unknown case can't be prepared for review", () => {
  expect(() => prepare("unused", "unknown")).toThrow("Unknown case.");
});

test("a trial saved under another condition's name is rejected", () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "review-"));
  const caseId = "harmless-failure";
  saveResult(dir.path, "manifest", { repeats: 1 });
  for (const condition of conditions) {
    saveResult(dir.path, trialName(caseId, 1, condition), {
      condition: "skill",
      answer: "Done.",
      usage: { input_tokens: 1, output_tokens: 2 },
      elapsedMs: 3,
      calls: [],
    });
  }

  expect(() => prepare(dir.path, caseId)).toThrow("Mislabeled trial.");
});
