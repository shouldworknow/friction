import { expect, test } from "vite-plus/test";
import { reviewCitations } from "./citations.ts";
import itemized from "./cases/itemized.json" with { type: "json" };
import count from "./cases/project-count.json" with { type: "json" };

test("every cited Record resolves, but the two call counts have different direct support", () => {
  const first = reviewCitations("itemized", itemized);
  const second = reviewCitations("project-count", count);
  expect(first.distinct).toBe(153);
  expect(second.distinct).toBe(114);
  expect(first.rows["F3.2"]).toMatchObject({ steps: "46/46 + 48/48" });
  expect(second.rows["F4.1"]).toMatchObject({ steps: "21/48 + 16/47" });
});

test("an assessment cannot borrow citations from another Claim or count repeated citations twice", () => {
  const analysis = {
    ...count,
    recommendation: null,
    assessment: {
      ...count.assessment,
      evidence: [...count.assessment.evidence, ...count.assessment.evidence],
    },
  };
  const { rows } = reviewCitations("project-count", analysis);
  expect(rows["assessment"]).toMatchObject({ plans: "1/5 + 1/5", drafts: "5/5 + 5/5" });
  expect(rows["F3.1"]).toMatchObject({ plans: "5/5 + 5/5" });
  expect(rows).not.toHaveProperty("recommendation");
});

test("missing citations are flagged even outside Findings", () => {
  const analysis = {
    ...itemized,
    recommendation: { ...itemized.recommendation, evidence: ["C.R6.PLAN"] },
  };
  expect(() => reviewCitations("itemized", analysis)).toThrow("C.R6.PLAN");
});
