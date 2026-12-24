import { expect, test } from "vite-plus/test";
import { recordScreens } from "../record-display.ts";

test("Record inspection shows each redaction reason once", () => {
  const [first] = recordScreens(1, [
    {
      kind: "request",
      turn: 1,
      line: 2,
      text: "[REDACTED] [REDACTED] [OMITTED] example",
      redactions: [
        { category: "credential", reason: "Credential in context" },
        { category: "credential", reason: "Credential in context" },
        { category: "omission", reason: "Incomplete inspection" },
      ],
    },
  ]);
  const screen = first?.text;
  expect(screen).toContain("Redaction (credential)  Credential in context");
  expect(screen?.match(/Credential in context/g)).toHaveLength(1);
  expect(screen).toContain("Redaction (omission)  Incomplete inspection");
});
