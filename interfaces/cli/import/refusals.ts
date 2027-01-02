import type { LineProblem, RefusalReason } from "@friction/ingestion/core";
import { Match } from "effect";
import { agents } from "../setup/agents.ts";

const lineProblems: Record<LineProblem, (agent: string) => string> = {
  notJson: (agent) =>
    `The line isn't complete JSON. If ${agent} is still writing this session, try again in a moment.`,
  otherSession: () =>
    "The event belongs to another session. Import a file that holds a single session.",
  noResult: () => "The call completed without a result or an error.",
  unsupported: (agent) =>
    `Friction doesn't support the format of this line. It may come from a different version of ${agent}.`,
  noHeader: () =>
    "A Codex session has to start with a session_meta header. Check that you chose the right file.",
  secondHeader: () => "Another session starts here. Import a file that holds a single session.",
  turnEnded: () => "The event belongs to a turn that had already ended.",
  emptyTurn: () => "The turn ended without any messages or calls.",
};

export const explainRefusal = Match.typeTags<RefusalReason, string>()({
  InvalidSessionId: ({ agent }) => `Provide the full ${agents[agent].name} session UUID.`,
  Unsearchable: ({ agent }) =>
    `Cannot search ${agents[agent].name} sessions. Provide a transcript path.`,
  NotFound: ({ agent }) =>
    `No matching ${agents[agent].name} session found. Provide a transcript path.`,
  Ambiguous: ({ agent }) =>
    `Multiple matching ${agents[agent].name} sessions found. Provide a transcript path.`,
  OtherSession: ({ agent }) =>
    `${agents[agent].name} transcript metadata does not match the selected session.`,
  UnreadableFile: ({ agent }) =>
    `Provide an absolute path to a readable, regular ${agents[agent].name} transcript file.`,
  TooLarge: ({ agent }) => `This ${agents[agent].name} transcript is too large to import.`,
  NotUtf8: ({ agent }) => `Expected a UTF-8 ${agents[agent].name} transcript.`,
  Compressed: ({ agent }) =>
    `Compressed ${agents[agent].name} session. Provide an uncompressed JSONL transcript.`,
  NoSession: ({ agent }) =>
    `No ${agents[agent].name} session in this file. Check that you chose the right file.`,
  UnreadableLine: ({ agent, line, problem }) => {
    const { name } = agents[agent];
    return `Can't read line ${line} of this ${name} session. ${lineProblems[problem](name)}`;
  },
  NoCompletedTurn: () => "No completed conversation turns to import.",
  ScannerFailed: () => "Credential inspection failed. Check the Kingfisher installation and retry.",
});
