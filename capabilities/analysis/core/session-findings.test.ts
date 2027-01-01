import { expect, test } from "vite-plus/test";
import { sessionFindingsRequest } from "./session-findings.ts";

const { request } = sessionFindingsRequest({ "src_one.R1": { text: "Move D-3" } });

const claim = { statement: "The agent asked twice.", evidence: ["src_one.R1"] };
const finding = {
  title: "The agent had to ask twice",
  summary: "One agent asked twice before it was answered.",
  whatHappened: [claim],
  exceptions: [],
  whyItMatters: "Each extra request costs time.",
  whatMightHelp: null,
};
const answer = (changes: object) => ({ findings: [{ ...finding, ...changes }] });

test("a Finding can go without exceptions and without advice", () => {
  expect(request.validate(answer({}))).toEqual(answer({}));
  expect(request.validate({ findings: [] })).toEqual({ findings: [] });
});

test.each([
  { problem: "nothing that happened", changes: { whatHappened: [] } },
  { problem: "no reason it matters", changes: { whyItMatters: " " } },
  { problem: "blank advice", changes: { whatMightHelp: "" } },
  { problem: "no summary", changes: { summary: undefined } },
  { problem: "a blank title", changes: { title: " " } },
  { problem: "a blank Claim", changes: { whatHappened: [{ ...claim, statement: "" }] } },
  { problem: "a Claim without Evidence", changes: { whatHappened: [{ ...claim, evidence: [] }] } },
  { problem: "a blank reference", changes: { whatHappened: [{ ...claim, evidence: ["  "] }] } },
  { problem: "a part that nobody asked for", changes: { severity: "high" } },
])("a Finding with $problem is rejected", ({ changes }) => {
  expect(() => request.validate(answer(changes))).toThrow(/findings/);
});

test.each(["whatHappened", "exceptions"])("an unknown Record in %s is rejected", (part) => {
  const unknown = { ...claim, evidence: ["src_one.R1", "src_one.R9"] };

  expect(() => request.validate(answer({ [part]: [unknown] }))).toThrow(
    "Unknown Evidence reference: src_one.R9",
  );
});

// Two refs in one, and names that every object has.
test.each(["src_one.R1-src_one.R2", "toString", "__proto__"])("%s isn't a Record", (id) => {
  const unknown = { ...claim, evidence: [id] };

  expect(() => request.validate(answer({ whatHappened: [unknown] }))).toThrow(id);
});
