const explanations = {
  noHeader:
    "A Codex session has to start with a session_meta header. Check that you chose the right file.",
  notJson:
    "The line isn't complete JSON. If Codex is still writing this session, try again in a moment.",
  secondHeader: "Another session starts here. Import a file that holds a single session.",
  otherSession: "The event belongs to another session. Import a file that holds a single session.",
  turnEnded: "The event belongs to a turn that had already ended.",
  emptyTurn: "The turn ended without any messages or calls.",
  noResult: "The call completed without a result or an error.",
  unsupported:
    "Friction doesn't support the format of this line. It may come from a different version of Codex.",
};

/** Explains a line in fixed words, so that the explanation can't quote the session. */
export class UnreadableLine extends Error {
  constructor(problem: keyof typeof explanations) {
    super(explanations[problem]);
  }
}
