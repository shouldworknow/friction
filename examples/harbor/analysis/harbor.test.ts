import { expect, test } from "vite-plus/test";
import { evidenceText, harbor } from "./harbor.ts";

test("the historical fixture preserves all five original Runs and their responses", () => {
  const { records } = harbor;
  expect(Object.keys(records)).toHaveLength(229);
  expect(records.TASK).toContain("Could you prepare a draft");
  expect(records.FOLLOWUP).toContain("Thinking back on the planning task");
  expect(JSON.stringify(records)).not.toContain("remainingEstimate");
  for (let run = 1; run <= 5; run++) {
    for (const kind of ["PLAN", "REF"]) expect(records).toHaveProperty(["R" + run + "." + kind]);
  }
  const calls = Object.entries(records).filter(([id]) => /^R\d+\.L/.test(id));
  expect(calls).toHaveLength(173);
  for (const [id] of calls) expect(evidenceText(records, id)).toContain("\n\n");
});

function issueLookups() {
  const records = new Map(Object.entries(harbor.records));

  return [...records.values()].flatMap((call) => {
    if (typeof call !== "object" || !("tool" in call) || call.tool !== "get_issue") return [];
    if (!("issueId" in call.arguments)) throw new Error("Missing issue ID");

    return [{ requested: call.arguments.issueId, response: records.get(call.result) }];
  });
}

test("each issue lookup points to the response for the requested issue", () => {
  const lookups = issueLookups();
  expect(lookups).toHaveLength(142);

  for (const { requested, response } of lookups) {
    expect(response).toMatchObject({ id: requested });
  }
});

test("reports a missing response instead of rendering undefined", () => {
  expect(() => evidenceText({ call: { result: "D2" } }, "call")).toThrow("Missing Record: D2");
});
