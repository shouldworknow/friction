import { expect, test } from "vite-plus/test";
import { validateAnalysis } from "@friction/analysis";
import { harborComparison } from "@friction/harbor/comparison";
import { renderHarborReport } from "@friction/harbor/report";
import partialClaim from "./cases/partial-comparison-claim.json" with { type: "json" };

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
