import { type RefusalReason, SessionRefused } from "@friction/ingestion/core";
import { Schema } from "effect";
import { expect, test } from "vite-plus/test";
import { importContract } from "../import/contract.ts";
import { run } from "./replying-server.ts";

const codex = { agent: "codex" } as const;
const claude = { agent: "claude" } as const;
const inCodex = { _tag: "UnreadableLine", ...codex, line: 12 } as const;
const inClaude = { _tag: "UnreadableLine", ...claude, line: 7 } as const;

const explanations: [RefusalReason, string][] = [
  [{ _tag: "InvalidSessionId", ...codex }, "Provide the full Codex session UUID."],
  [
    { _tag: "Unsearchable", ...claude },
    "Cannot search Claude Code sessions. Provide a transcript path.",
  ],
  [{ _tag: "NotFound", ...codex }, "No matching Codex session found. Provide a transcript path."],
  [
    { _tag: "Ambiguous", ...claude },
    "Multiple matching Claude Code sessions found. Provide a transcript path.",
  ],
  [
    { _tag: "OtherSession", ...claude },
    "Claude Code transcript metadata does not match the selected session.",
  ],
  [
    { _tag: "UnreadableFile", ...codex },
    "Provide an absolute path to a readable, regular Codex transcript file.",
  ],
  [{ _tag: "TooLarge", ...codex }, "This Codex transcript is too large to import."],
  [{ _tag: "NotUtf8", ...claude }, "Expected a UTF-8 Claude Code transcript."],
  [
    { _tag: "Compressed", ...codex },
    "Compressed Codex session. Provide an uncompressed JSONL transcript.",
  ],
  [
    { _tag: "NoSession", ...claude },
    "No Claude Code session in this file. Check that you chose the right file.",
  ],
  [{ _tag: "NoCompletedTurn" }, "No completed conversation turns to import."],
  [
    { _tag: "ScannerFailed" },
    "Credential inspection failed. Check the Kingfisher installation and retry.",
  ],
  [
    { ...inCodex, problem: "notJson" },
    "Can't read line 12 of this Codex session. The line isn't complete JSON. If Codex is still writing this session, try again in a moment.",
  ],
  [
    { ...inClaude, problem: "otherSession" },
    "Can't read line 7 of this Claude Code session. The event belongs to another session. Import a file that holds a single session.",
  ],
  [
    { ...inCodex, problem: "noResult" },
    "Can't read line 12 of this Codex session. The call completed without a result or an error.",
  ],
  [
    { ...inClaude, problem: "unsupported" },
    "Can't read line 7 of this Claude Code session. Friction doesn't support the format of this line. It may come from a different version of Claude Code.",
  ],
  [
    { ...inCodex, line: 1, problem: "noHeader" },
    "Can't read line 1 of this Codex session. A Codex session has to start with a session_meta header. Check that you chose the right file.",
  ],
  [
    { ...inCodex, problem: "secondHeader" },
    "Can't read line 12 of this Codex session. Another session starts here. Import a file that holds a single session.",
  ],
  [
    { ...inCodex, problem: "turnEnded" },
    "Can't read line 12 of this Codex session. The event belongs to a turn that had already ended.",
  ],
  [
    { ...inCodex, problem: "emptyTurn" },
    "Can't read line 12 of this Codex session. The turn ended without any messages or calls.",
  ],
];

test.for(explanations)("a refusal from the server is explained: %o", async ([reason, says]) => {
  const failure = Schema.encodeSync(importContract.failure)(new SessionRefused({ reason }));

  const { error } = await run(["import", "codex", "session.jsonl"], [{ failure }]);

  expect(error()).toBe(says);
});
