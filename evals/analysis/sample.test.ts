import { expect, test } from "vite-plus/test";
import sample from "@friction/harbor/sample.json" with { type: "json" };
import { assignments } from "./criteria.ts";

test("the manual arithmetic count cites every reflection, including the exception", () => {
  const firstClaim = sample.findings[0]?.claims[0];
  expect(firstClaim?.statement).toContain("Four actors");
  expect(firstClaim?.evidence).toEqual(
    expect.arrayContaining(["R1.REF", "R2.REF", "R3.REF", "R4.REF", "R5.REF"]),
  );
});

test("the customer commitment Claim cites each assignment", () => {
  const claim = sample.findings[1]?.claims[0];
  expect(assignments).toHaveLength(5);
  expect(claim?.evidence).toEqual(expect.arrayContaining(assignments));
});
