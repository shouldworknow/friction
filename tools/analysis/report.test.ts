import { expect, test } from "vite-plus/test";
import { validateAnalysis } from "@friction/analysis";
import { harbor } from "./harbor.ts";
import { renderReport } from "./report.ts";
import sample from "./sample.json" with { type: "json" };

test("every sample citation opens its Record in a self-contained report", () => {
  const html = renderReport(validateAnalysis(sample, harbor.records), harbor, "Review");
  const citations = sample.findings.flatMap((finding) =>
    finding.claims.flatMap((claim) => claim.evidence),
  );

  const buttons = [...html.matchAll(/<button popovertarget="record-([^"]+)">([^<]+)<\/button>/g)];
  expect(buttons.map(([, , label]) => label)).toEqual(citations);
  for (const [, target, label] of buttons) expect(target).toBe(label);

  const popovers = [...html.matchAll(/<aside popover id="record-([^"]+)">/g)];
  expect(popovers.map(([, id]) => id)).toEqual([...new Set(citations)]);

  expect(html).toContain("I counted carryovers at their full point values");
  expect(html.indexOf(sample.findings[0]!.title)).toBeLessThan(
    html.indexOf(sample.findings[1]!.title),
  );
});

test("shows the result of a cited call and treats generated text as plain text", () => {
  const analysis = validateAnalysis(
    {
      findings: [
        {
          title: "<script>alert(1)</script>",
          claims: [{ statement: "a & b", evidence: ["R4.L12-13"] }],
        },
      ],
    },
    harbor.records,
  );
  const html = renderReport(analysis, harbor, "Test");
  expect(html).not.toContain("<script>");
  expect(html).toContain("a &amp; b");
  expect(html).toContain("Prevent duplicate carrier webhook processing");
});

test("reports an empty analysis explicitly", () => {
  expect(renderReport({ findings: [] }, harbor, "Test")).toContain("No Findings");
});

test("resolves citations against the input being reported", () => {
  const input = {
    ...harbor,
    goal: "Review a revised plan",
    records: { "R4.PLAN": "A revised proposal" },
  };
  const analysis = validateAnalysis(
    {
      findings: [{ title: "Revision", claims: [{ statement: "Revised", evidence: ["R4.PLAN"] }] }],
    },
    input.records,
  );
  const html = renderReport(analysis, input, "Test");
  expect(html).toContain("A revised proposal");
  expect(html).toContain(input.goal);
  expect(html).not.toContain("I used the full issue estimates");
});

test("labels the historical data even for a newly generated report", () => {
  const html = renderReport({ findings: [] }, harbor, "Codex CLI");
  expect(html).toContain("before Harbor exposed remaining estimates");
});
