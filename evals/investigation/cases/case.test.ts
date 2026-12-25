import { expect, test } from "vite-plus/test";
import { resolveChecklist } from "./case.ts";

const checklist = {
  facts: [{ label: "slow sessions", anyOf: ["26"] }],
  sources: [{ label: "exceptions", sessions: [2, 0] }],
};

test("a checklist names its sessions by the Sources they were imported as", () => {
  expect(resolveChecklist(checklist, ["src_a", "src_b", "src_c"])).toEqual({
    facts: checklist.facts,
    sources: [{ label: "exceptions", sourceIds: ["src_c", "src_a"] }],
  });
});

test("a checklist cannot name a session that was not imported", () => {
  expect(() => resolveChecklist(checklist, ["src_a", "src_b"])).toThrow(/session/i);
});
