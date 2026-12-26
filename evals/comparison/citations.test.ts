import { assert, expect, test } from "vite-plus/test";
import { reviewCitations } from "./citations.ts";
import { savedComparison } from "./cases.ts";
import { packet } from "./evaluate.ts";

const itemized = savedComparison("itemized");
const projectCount = savedComparison("project-count");

test("counts a Record once across Claims while retaining each Claim’s own citations", () => {
  const analysis = {
    assessment: [
      { statement: "Both handoffs mention capacity.", evidence: ["B.R1.PLAN", "C.R1.PLAN"] },
    ],
    recommendation: {
      statement: "Inspect the draft.",
      evidence: ["C.R1.PLAN", "C.R1.AFTER", "C.R1.TURN2"],
    },
    findings: [
      {
        title: "Draft",
        claims: [{ statement: "The selection was saved.", evidence: ["C.R1.AFTER", "C.R1.STEP6"] }],
      },
    ],
  };

  const { distinct, rows } = reviewCitations(packet("project-count", analysis));

  expect(distinct).toBe(5);
  expect(rows["R"]).toMatchObject({
    plans: "0/5 + 1/5",
    drafts: "0/5 + 1/5",
    steps: "0/48 + 0/47",
    turns: "0/28 + 1/27",
  });
});

test("a Claim shows how many Runs of each Investigation it cites", () => {
  const evidence = ["B.R1.PLAN", "B.R1.AFTER", "B.R2.STEP1", "C.R1.PLAN"];
  const analysis = {
    assessment: [{ statement: "Every Run saved a draft.", evidence }],
    recommendation: null,
    findings: [],
  };

  const { rows } = reviewCitations(packet("project-count", analysis));

  expect(rows["A1"]).toMatchObject({ runs: "2/5 + 1/5" });
});

test("an assessment cannot borrow citations from another Claim or count repeated citations twice", () => {
  const [assessment] = projectCount.assessment;
  assert.isDefined(assessment);
  const repeated = [...assessment.evidence, ...assessment.evidence];
  const analysis = {
    ...projectCount,
    recommendation: null,
    assessment: [{ ...assessment, evidence: repeated }],
  };

  const { rows } = reviewCitations(packet("project-count", analysis));

  expect(rows["A1"]).toMatchObject({ plans: "1/5 + 1/5", drafts: "5/5 + 5/5" });
  expect(rows["F3.1"]).toMatchObject({ plans: "5/5 + 5/5" });
  expect(rows).not.toHaveProperty("R");
});

test("missing citations are flagged even outside Findings", () => {
  const analysis = {
    ...itemized,
    recommendation: { ...itemized.recommendation, evidence: ["C.R6.PLAN"] },
  };

  expect(() => packet("itemized", analysis)).toThrow("C.R6.PLAN");
});
