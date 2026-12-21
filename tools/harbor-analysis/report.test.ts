import { expect, test } from "vite-plus/test";
import { validateAnalysis } from "@friction/analysis";
import { harbor } from "./harbor.ts";
import { renderHarborReport } from "./report.ts";
import sample from "./sample.json" with { type: "json" };
import { harborComparison } from "./comparison.ts";
import partialClaim from "./evaluation/cases/partial-comparison-claim.json" with { type: "json" };
import comparisonSample from "./comparison.sample.json" with { type: "json" };

test("every sample citation opens its Record in a self-contained report", () => {
  const html = renderHarborReport(validateAnalysis(sample, harbor.records), harbor, "Review");
  const citations = sample.findings.flatMap((finding) =>
    finding.claims.flatMap((claim) => claim.evidence),
  );

  const buttons = [...html.matchAll(/<button popovertarget="record-([^"]+)">([^<]+)<\/button>/g)];
  expect(buttons.map(([, , label]) => label)).toEqual(citations);
  for (const [, target, label] of buttons) expect(target).toBe(label);

  const popovers = [...html.matchAll(/<aside popover id="record-([^"]+)">/g)];
  expect(popovers.map(([, id]) => id)).toEqual([...new Set(citations)]);

  expect(html).toContain("I counted carryovers at their full point values");
  const headings = [...html.matchAll(/<h2><span>\d+<\/span> (.*?)<\/h2>/g)];
  expect(headings.map(([, title]) => title)).toEqual(sample.findings.map(({ title }) => title));
});

test("each citation displays its own Record, including the response to a tool call", () => {
  const input = {
    ...harbor,
    records: {
      request: "<question>",
      call: { tool: "lookup", result: "reply" },
      reply: { text: "found & saved" },
    },
  };
  const claim = { statement: "A request was answered.", evidence: ["request", "call"] };
  const analysis = { findings: [{ title: "Answer", claims: [claim] }] };

  const html = renderHarborReport(analysis, input, "Test");

  const popovers = new Map(
    [...html.matchAll(/<aside popover id="record-([^"]+)">([\s\S]*?)<\/aside>/g)].map(
      ([, id, body]) => [id, body],
    ),
  );
  expect(popovers.get("request")).toContain("&lt;question&gt;");
  expect(popovers.get("request")).not.toContain("found &amp; saved");
  expect(popovers.get("call")).toContain("lookup");
  expect(popovers.get("call")).toContain("found &amp; saved");
  expect(html).not.toContain("<question>");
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
  const html = renderHarborReport(analysis, harbor, "Test");
  expect(html).not.toContain("<script>");
  expect(html).toContain("a &amp; b");
  expect(html).toContain("Prevent duplicate carrier webhook processing");
});

test("reports an empty analysis explicitly", () => {
  expect(renderHarborReport({ findings: [] }, harbor, "Test")).toContain("No Findings");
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
  const html = renderHarborReport(analysis, input, "Test");
  expect(html).toContain("A revised proposal");
  expect(html).toContain(input.goal);
  expect(html).not.toContain("I used the full issue estimates");
});

test("labels the historical data even for a newly generated report", () => {
  const html = renderHarborReport({ findings: [] }, harbor, "Codex CLI");
  expect(html).toContain("before Harbor exposed remaining estimates");
});

test("Evidence is grouped per Claim even when the analyst interleaved Investigations", () => {
  const analysis = {
    findings: [
      {
        title: "Scope",
        claims: [
          { statement: "Plans differ", evidence: ["C.R2.PLAN", "B.R2.PLAN", "C.R1.PLAN"] },
          { statement: "After only", evidence: ["C.R1.PLAN"] },
        ],
      },
    ],
  };
  const html = renderHarborReport(analysis, harborComparison, "Test");
  const claims = html.split("<article>")[1]!.split("</article>")[0]!.split("<p>After only</p>");
  expect(claims[0]).toMatch(
    /Baseline · 1[\s\S]*B\.R2\.PLAN[\s\S]*After the Change · 2[\s\S]*C\.R2\.PLAN[\s\S]*C\.R1\.PLAN/,
  );
  expect(claims[1]).toContain("After the Change · 1");
  expect(claims[1]).not.toContain("Baseline");
  expect(html.match(/<aside popover id="record-C.R1.PLAN"/g)).toHaveLength(1);
});

test("long Evidence lists can be explored by Run without losing any references", () => {
  const html = renderHarborReport(comparisonSample, harborComparison, "Test");
  expect(html).toMatch(/<summary>Run 5 · 25 lookups[^<]+<span>\(26 Records\)<\/span><\/summary>/);
  const references = comparisonSample.findings.flatMap((f) => f.claims.flatMap((c) => c.evidence));
  const articles = html.slice(html.indexOf("<article>"));
  const buttons = [...articles.matchAll(/<button popovertarget="record-([^"]+)">/g)].map(
    ([, id]) => id,
  );
  expect(buttons.toSorted((a, b) => a!.localeCompare(b!))).toEqual(
    references.toSorted((a, b) => a.localeCompare(b)),
  );
  const targets = [...html.matchAll(/<aside popover id="record-([^"]+)">/g)].map(([, id]) => id);
  expect(targets).toEqual([...new Set(references)]);
});

test("compares saved drafts on the same basis even when no analyst reports the totals", () => {
  const html = renderHarborReport({ findings: [] }, harborComparison, "Codex CLI");
  const rows = [...html.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(([, row]) =>
    row!
      .replaceAll(/<[^>]+>/g, " ")
      .trim()
      .replaceAll(/\s+/g, " "),
  );
  expect(rows).toEqual([
    "Draft Baseline After the Change",
    "Issues 7 8",
    "Original points 29 32",
    "Remaining points 26 29",
    "Buffer out of 30 4 1",
  ]);
  expect(html).toContain("Baseline agents could only see original estimates");
  for (const id of ["B.AFTER", "C.AFTER", "C.BEFORE", "C.TASK"]) {
    expect(html).toContain(`popovertarget="record-${id}"`);
    expect(html).toContain(`<aside popover id="record-${id}"`);
  }
  expect(html).toContain("No Findings");
  expect(renderHarborReport({ findings: [] }, harbor, "Test")).not.toContain("<table");
});

test("separates all recorded lookups from citations, including repeated calls and shorter searches", () => {
  const html = renderHarborReport(comparisonSample, harborComparison, "Test");
  expect(html.match(/142 of 142 lookups cited/g)).toHaveLength(2);
  expect(html).toContain("Run 4 · 30 lookups · 29 distinct issues · Repeated PLT-32");
  expect(html).toContain("Run 1 · 30 lookups · 29 distinct issues · Repeated PLT-32");
  for (const run of [5, 4]) {
    expect(html).toContain(
      `Run ${run} · 25 lookups · 25 distinct issues · Skipped PLT-35, PLT-44, PLT-51, PLT-62`,
    );
  }
});

test("partially cited lookup histories never masquerade as shorter searches", () => {
  const evidence = Object.keys(harborComparison.records).filter((id) => id.startsWith("C.R1.L"));
  const subset = evidence.filter((id) => id !== "C.R1.L16-17");
  const claim = { statement: "Sample", evidence: [...subset, "C.R1.L18-19"] };
  const analysis = { findings: [{ title: "Work", claims: [claim] }] };
  const html = renderHarborReport(analysis, harborComparison, "Test");
  expect(html).toContain("29 of 142 lookups cited");
  expect(html).toContain("29 lookups cited");
  expect(html).toContain("Run 1 · 30 lookups · 29 distinct issues · Repeated PLT-32");
  expect(html).not.toContain('popovertarget="record-C.R1.L16-17"');
});

test("a real Comparison found both shorter searches but cited only a fraction of the calls", () => {
  const analysis = validateAnalysis(
    { findings: [{ title: "Issue lookups", claims: [partialClaim] }] },
    harborComparison.records,
  );
  const html = renderHarborReport(analysis, harborComparison, "Codex CLI");

  expect(html.match(/34 of 142 lookups cited/g)).toHaveLength(2);
  expect(html.match(/25 lookups · 25 distinct issues · Skipped/g)).toHaveLength(2);
  expect(html.match(/30 lookups · 29 distinct issues · Repeated PLT-32/g)).toHaveLength(2);
});
