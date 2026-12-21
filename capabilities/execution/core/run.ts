export type Action = { id: string; name: string; params: unknown };

export type ActionResult =
  | { state: "responded"; response: unknown; feedback: string; isError: boolean }
  | {
      state: "blocked";
      reason: "unknown-tool" | "permission";
      intervention: string;
      isError: true;
    };

export type Step = Action & ({ state: "attempted" } | ActionResult);

export type MessagePart = { type: "text"; text: string } | ({ type: "tool-call" } & Action);

export type Turn = { parts: MessagePart[]; finish: string; usage: Usage };
export type Reflection = { text: string; finish: string; usage: Usage };

export type Tokens = { input: number; output: number };
type Usage = { input: number | undefined; output: number | undefined };

export type Scenario = {
  task: string;
  followup: string;
  limits: Tokens & { turns: number };
};

export function remainingTokens(budget: Tokens, usage: Usage): Tokens | RunInterrupted {
  if (usage.input === undefined || usage.output === undefined) {
    return new RunInterrupted("usage-unavailable");
  }

  const input = budget.input - usage.input;
  const output = budget.output - usage.output;
  if (input <= 0 || output <= 0) return new RunInterrupted("token-limit");
  return { input, output };
}

export function interpretTurn(turn: Turn) {
  const calls = turn.parts.filter((part) => part.type === "tool-call");
  if (turn.finish === "tool-calls" && calls.length > 0) {
    const actions = calls.map(({ id, name, params }) => ({ id, name, params }));
    return { kind: "actions", actions } as const;
  }
  if (turn.finish === "stop" && calls.length === 0) {
    const text = turn.parts
      .filter((part) => part.type === "text")
      .map((part) => part.text)
      .join("");
    if (text.trim()) return { kind: "handoff", text } as const;
  }
  return { kind: "incomplete" } as const;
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
