import * as Result from "effect/Result";

export type Action = { readonly id: string; readonly name: string; readonly params: unknown };

/** What the system returned to the Actor. */
export type Response = {
  readonly state: "responded";
  readonly response: unknown;
  readonly feedback: string;
  readonly isError: boolean;
};

/** An Action that Friction stopped before it reached the system. */
export type Blocked = {
  readonly state: "blocked";
  readonly reason: "unknown-tool" | "permission" | "invalid-arguments";
  readonly intervention: string;
  readonly isError: true;
};

export type ActionResult = Response | Blocked;

export type Step = Action & ({ readonly state: "attempted" } | ActionResult);

export type MessagePart =
  | { readonly type: "text"; readonly text: string }
  | ({ readonly type: "tool-call" } & Action);

export type Turn = {
  readonly parts: readonly MessagePart[];
  readonly finish: string;
  readonly usage: Usage;
};
export type Reflection = { readonly text: string; readonly finish: string; readonly usage: Usage };

export type Tokens = { readonly input: number; readonly output: number };
type Usage = { readonly input: number | undefined; readonly output: number | undefined };

export type Scenario = {
  readonly task: string;
  readonly limits: Tokens & { readonly turns: number };
};

/** What the Actor's turn asks the Run to do next. */
type TurnOutcome =
  | { readonly kind: "actions"; readonly actions: readonly Action[] }
  | { readonly kind: "handoff"; readonly text: string }
  | { readonly kind: "incomplete" };

export function remainingTokens(
  budget: Tokens,
  usage: Usage,
): Result.Result<Tokens, RunInterrupted> {
  if (usage.input === undefined || usage.output === undefined) {
    return Result.fail(new RunInterrupted("usage-unavailable"));
  }

  const input = budget.input - usage.input;
  const output = budget.output - usage.output;
  if (input <= 0 || output <= 0) return Result.fail(new RunInterrupted("token-limit"));
  return Result.succeed({ input, output });
}

export function interpretTurn(turn: Turn): TurnOutcome {
  const calls = turn.parts.filter((part) => part.type === "tool-call");
  if (turn.finish === "tool-calls" && calls.length > 0) {
    const actions = calls.map(({ id, name, params }) => ({ id, name, params }));
    return { kind: "actions", actions };
  }
  if (turn.finish === "stop" && calls.length === 0) {
    const text = turn.parts
      .filter((part) => part.type === "text")
      .map((part) => part.text)
      .join("");
    if (text.trim()) return { kind: "handoff", text };
  }
  return { kind: "incomplete" };
}

const interruptions = {
  "usage-unavailable": "Actor token usage unavailable",
  "token-limit": "Run token limit reached",
  "turn-limit": "Turn limit reached",
  "incomplete-turn": "Incomplete actor turn",
  "incomplete-reflection": "Incomplete reflection",
  interface: "Interface request interrupted",
};

export class RunInterrupted extends Error {
  readonly reason: keyof typeof interruptions;
  constructor(reason: keyof typeof interruptions, message = interruptions[reason]) {
    super(message);
    this.reason = reason;
  }
}
