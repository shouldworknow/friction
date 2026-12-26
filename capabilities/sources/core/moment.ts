/**
 * Something that happened in a session, as a person reads it: a message, a call or a turn that was
 * left out. A call covers its Action and its Feedback.
 */
export type Moment = {
  /** The position of its first Record. */
  position: number;
  at: string | null;
  /** At least how many credentials Friction hid. A Record keeps why, not how often. */
  hidden: number;
} & (
  | { kind: "request" | "agent"; text: string; shortened: boolean }
  | {
      kind: "call";
      server: string;
      tool: string;
      failed: boolean;
      /** The start of what a failed call answered. */
      error: string | null;
      feedbackPosition: number;
    }
  | { kind: "omission" }
);
