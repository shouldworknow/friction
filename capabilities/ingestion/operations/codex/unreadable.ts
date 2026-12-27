import { explained } from "../session/unreadable.ts";

/** Problems that only a Codex session can have, because of its header and the turns it marks. */
export const unreadableCodex = explained({
  noHeader: () =>
    "A Codex session has to start with a session_meta header. Check that you chose the right file.",
  secondHeader: () => "Another session starts here. Import a file that holds a single session.",
  turnEnded: () => "The event belongs to a turn that had already ended.",
  emptyTurn: () => "The turn ended without any messages or calls.",
});
