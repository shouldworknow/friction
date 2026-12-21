import { expect, test } from "vite-plus/test";
import { validateAnalysis } from "./analysis.ts";

const records = { request: "Save a note", reply: "Note saved" };
const claim = { statement: "The actor received confirmation.", evidence: ["request", "reply"] };
const finding = { title: "Save confirmation", claims: [claim] };

test("citations resolve only against the supplied Records", () => {
  expect(() => validateAnalysis({ findings: [finding] }, { request: records.request })).toThrow(
    "reply",
  );
});

test("accepts supported structures, including no discoveries", () => {
  expect(validateAnalysis({ findings: [finding] }, records)).toEqual({ findings: [finding] });
  expect(validateAnalysis({ findings: [] }, records)).toEqual({ findings: [] });
});
test.each(["nonexistent", "request-reply", "toString", "__proto__"])(
  "rejects unknown citation %s anywhere in the report",
  (id) => {
    expect(() =>
      validateAnalysis(
        {
          findings: [
            finding,
            { ...finding, claims: [claim, { ...claim, evidence: ["request", id] }] },
          ],
        },
        records,
      ),
    ).toThrow(id);
  },
);
test.each([
  null,
  { ...finding, unexpected: true },
  { title: " ", claims: [claim] },
  { ...finding, claims: [] },
  { ...finding, claims: [{ ...claim, statement: "" }] },
  { ...finding, claims: [{ ...claim, evidence: [] }] },
  { ...finding, claims: [{ ...claim, evidence: ["  "] }] },
])("rejects incomplete Findings %#", (bad) => {
  expect(() => validateAnalysis({ findings: [bad] }, records)).toThrow(/findings/);
});
