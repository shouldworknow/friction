import { expect, test } from "vite-plus/test";
import { validateAnalysis } from "./index.ts";
import { codexPrompt } from "./analyst-prompt.ts";

const records = { request: "Save a note", reply: "Note saved" };
const claim = { statement: "The actor received confirmation.", evidence: ["request", "reply"] };
const finding = { title: "Save confirmation", claims: [claim] };

test("the prompt uses only the supplied context and Records", () => {
  const prompt = codexPrompt({
    brief: "Study note taking.",
    goal: "Can people verify a save?",
    recordGuide: "reply is the full response.",
    records,
  });
  expect(prompt).toContain("Study note taking.");
  expect(prompt).toContain("Can people verify a save?");
  expect(prompt).toContain("reply is the full response.");
  expect(prompt).toContain("records.json");
  expect(prompt).not.toContain(JSON.stringify(records));
});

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
