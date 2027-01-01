import type { LineProblem, RefusalReason } from "@friction/ingestion/core";
import { Match } from "effect";
import { agents } from "../src/sources/words.ts";

export const sessionGone =
  "Friction can’t find this session any more. Look for it in the list again.";

const lineProblems: Record<LineProblem, (agent: string) => string> = {
  notJson: (agent) =>
    `The line isn’t complete JSON. If ${agent} is still writing this session, try again in a moment.`,
  otherSession: () =>
    "It belongs to another session, and Friction reads only files that hold a single one.",
  noResult: () => "A call there ended without a result or an error.",
  unsupported: (agent) =>
    `Friction doesn’t support its format, which may come from a different version of ${agent}.`,
  noHeader: () => "A Codex session has to start with a header that names it.",
  secondHeader: () =>
    "Another session starts there, and Friction reads only files that hold a single one.",
  turnEnded: () => "It belongs to a turn that had already ended.",
  emptyTurn: () => "A turn ends there without any messages or calls.",
};

/** For a person who chose a session from the list, and can't give a path or an ID instead. */
export const explainRefusal = Match.typeTags<RefusalReason, string>()({
  Unsearchable: ({ agent }) =>
    `Friction can’t search your ${agents[agent]} sessions. Check that it can open the folder that keeps them.`,
  UnreadableFile: () => sessionGone,
  TooLarge: () => "This session is too large to import.",
  NotUtf8: () => "This session’s file isn’t valid UTF-8 text, so Friction can’t read it.",
  NoSession: ({ agent }) =>
    `This session’s file no longer holds a ${agents[agent]} session. Choose another from the list.`,
  UnreadableLine: ({ agent, line, problem }) =>
    `Friction can’t read line ${line} of this ${agents[agent]} session. ${lineProblems[problem](agents[agent])}`,
  NoCompletedTurn: () =>
    "This session has nothing to import yet. Try again once the agent has finished answering.",
  ScannerFailed: () =>
    "Friction’s credential scanner failed, so it can’t read sessions safely. Try again. If it still fails, check that Kingfisher is installed, then restart Friction.",
  // A browser reviews a file that was listed, so it can't meet these today. The list leaves out
  // compressed files, and the others come from looking for a session by its ID.
  Compressed: () => "This session’s file is compressed, so Friction can’t read it.",
  InvalidSessionId: () => sessionGone,
  NotFound: () => sessionGone,
  Ambiguous: () => sessionGone,
  OtherSession: () => sessionGone,
});
