import type { SessionEnding } from "./errors.ts";

/** A coding agent that runs the analyst's loop. Friction gives each the same prompt and files. */
export type Analyst = {
  product: string;
  model: string;
  run: (
    prompt: string,
    files: Files,
    schema: object,
    control?: SessionControl,
  ) => Promise<{ events: unknown[]; candidate: unknown }>;
};

/** The JSON files a session may read, by name. */
export type Files = Readonly<Record<string, unknown>>;

/**
 * Whose sign-in a session uses, what it must not read, and what stops it early. Without `signIn`,
 * the session uses the agent home of this process. With it, a missing `home` means the agent's
 * default one. `hidden` adds to the files that no session may read. `onStart` hears once the coding
 * agent has started with the prompt.
 */
export type SessionControl = {
  readonly signIn?: { readonly home: string | undefined };
  readonly hidden?: readonly string[];
  readonly signal?: AbortSignal;
  readonly onStart?: (() => void) | undefined;
};

/**
 * A session that ended without an answer. The message says how, and never quotes the session.
 * `missing` means the coding agent isn't installed. `outdated` means it is too old to keep away
 * from other files. `timedOut` means it reached the time a session gets. `stopped` means something
 * else ended it first: the Analysis was no longer wanted, or the process was killed from outside,
 * as the system does when memory runs out. Any other reason says how it ended by itself.
 */
export class SessionFailure extends Error {
  readonly reason: "missing" | "outdated" | "timedOut" | "stopped" | SessionEnding;
  constructor(message: string, reason: SessionFailure["reason"]) {
    super(message);
    this.reason = reason;
  }
}
