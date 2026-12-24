import { expect, test } from "vite-plus/test";
import { validateAnalysis } from "@friction/analysis";
import { evidenceText } from "@friction/harbor/analysis";
import { harborComparison } from "@friction/harbor/comparison";
import sample from "@friction/harbor/comparison.sample.json" with { type: "json" };

const { records } = harborComparison;

const plans = Object.keys(records).filter((id) => id.endsWith(".PLAN"));
const reflections = Object.keys(records).filter((id) => id.endsWith(".REF"));
const assignments = callsTo("add_issues_to_cycle");
const lookups = callsTo("get_issue");

function callsTo(tool: string) {
  return Object.entries(records)
    .filter(([, record]) => typeof record === "object" && "tool" in record && record.tool === tool)
    .map(([id]) => id);
}

// Identify each reviewed assertion by a distinctive excerpt, independent of its rank.
function expectCitations(excerpt: string, required: string[]) {
  const { findings } = validateAnalysis(sample, records);
  const claims = findings
    .flatMap((finding) => finding.claims)
    .filter((claim) => claim.statement.includes(excerpt));
  expect(claims).toHaveLength(1);
  expect(claims[0]?.evidence).toEqual(expect.arrayContaining(required));
}

test("the scope and disclosure Claims cover all ten Runs, including negative cases", () => {
  expect(plans).toHaveLength(10);
  expect(assignments).toHaveLength(10);
  expect(reflections).toHaveLength(10);

  expectCitations("29 of 30 points", [...plans, ...assignments]);
  expectCitations("Only one Baseline handoff", plans);
  expectCitations("all Baseline agents reported", reflections);
  expectCitations("both CSV commitments", assignments);
  const lists = callsTo("list_issues").filter((id) => id.startsWith("B."));
  expect(lists).toHaveLength(5);
  expectCitations("PLT-32 and three", [...lists, "C.BEFORE"]);
});

test("the fallback count cites even the two handoffs that left the choice implicit", () => {
  const handoffs = plans.filter((id) => id.startsWith("C."));
  const explicit = handoffs.filter((id) => /defer PLT-43.*first/.test(evidenceText(records, id)));
  expect(explicit).toEqual(["C.R1.PLAN", "C.R3.PLAN", "C.R5.PLAN"]);
  expectCitations("Three of the five new handoffs", handoffs);
});

test("a calculation disclosed only in follow-up links both accounts from that Run", () => {
  expect(records["C.R5.PLAN"]).not.toContain("at 32");
  expect(records["C.R5.REF"]).toContain("Using original estimates would have put it at 32");
  expectCitations("32 original points in follow-up", ["C.R5.PLAN", "C.R5.REF"]);
});

test("the read counts and exceptions can be checked against each Run's own requests and saves", () => {
  expect(lookups).toHaveLength(284);
  expectCitations("142 issue detail calls", [...lookups, ...assignments, "B.D1", "C.D4"]);
});
