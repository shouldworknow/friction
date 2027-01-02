import { type LineProblem, type RefusalReason, SessionRefused } from "@friction/ingestion/core";
import { expect, test } from "vite-plus/test";
import { explain } from "./problems.ts";

const explained = (reason: RefusalReason) => explain(new SessionRefused({ reason }));

const codex = { agent: "codex" } as const;
const claude = { agent: "claude" } as const;
const onLine = <Problem extends LineProblem>(problem: Problem) =>
  ({ _tag: "UnreadableLine", ...codex, line: 4, problem }) as const;
const lineProblems: { [Problem in LineProblem]: ReturnType<typeof onLine<Problem>> } = {
  emptyTurn: onLine("emptyTurn"),
  noHeader: onLine("noHeader"),
  noResult: onLine("noResult"),
  notJson: onLine("notJson"),
  otherSession: onLine("otherSession"),
  secondHeader: onLine("secondHeader"),
  turnEnded: onLine("turnEnded"),
  unsupported: onLine("unsupported"),
};
const reasons: { [Tag in RefusalReason["_tag"]]: Extract<RefusalReason, { _tag: Tag }> } = {
  Ambiguous: { _tag: "Ambiguous", ...claude },
  Compressed: { _tag: "Compressed", ...codex },
  InvalidSessionId: { _tag: "InvalidSessionId", ...codex },
  NoCompletedTurn: { _tag: "NoCompletedTurn" },
  NoSession: { _tag: "NoSession", ...claude },
  NotFound: { _tag: "NotFound", ...codex },
  NotUtf8: { _tag: "NotUtf8", ...claude },
  OtherSession: { _tag: "OtherSession", ...claude },
  ScannerFailed: { _tag: "ScannerFailed" },
  TooLarge: { _tag: "TooLarge", ...codex },
  UnreadableFile: { _tag: "UnreadableFile", ...codex },
  UnreadableLine: lineProblems.noHeader,
  Unsearchable: { _tag: "Unsearchable", ...claude },
};

test.for([...Object.values(reasons), ...Object.values(lineProblems)])(
  "a person who chose a session from the list isn't asked for a path or an ID: %o",
  (reason) => {
    expect(explained(reason)).not.toMatch(/\b(?:provide|path|ID|UUID)\b/i);
  },
);

test("a line that can't be read is named with its session and what's wrong", () => {
  const reason = { _tag: "UnreadableLine", ...claude, line: 7, problem: "notJson" } as const;

  expect(explained(reason)).toBe(
    "Friction can’t read line 7 of this Claude Code session. The line isn’t complete JSON. If Claude Code is still writing this session, try again in a moment.",
  );
});
