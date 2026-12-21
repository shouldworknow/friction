import { Effect } from "effect";
import { LanguageModel, Prompt, Tool, Toolkit, type Response } from "effect/ai";

type MessagePart = { type: "text"; text: string } | ({ type: "tool-call" } & Action);

type Action = { name: string; params: unknown; id: string };
type Feedback =
  | { feedback: string; isError: boolean; response: unknown }
  | { feedback: string; isError: true; blocked: true };
export type Interface = {
  instructions: string;
  tools: readonly {
    name: string;
    description?: string | undefined;
    inputSchema: Record<string, unknown>;
  }[];
  perform: (action: Action) => Effect.Effect<Feedback, Error>;
};

type Scenario = {
  task: string;
  followup: string;
  limits: { turns: number; input: number; output: number };
};

type Completion = { finish: Response.FinishReason; usage: ReturnType<typeof tokens> };

export type ExecutionRecord =
  | ["INTERFACE", Pick<Interface, "instructions" | "tools">]
  | [`TURN${number}`, Completion & { parts: MessagePart[] }]
  | [`STEP${number}`, Action | (Action & Feedback)]
  | ["REFLECTION", Completion & { text: string }]
  | ["PLAN" | "REF", string];

type RecordEntry = (...entry: ExecutionRecord) => void;

function messageParts<T extends Record<string, Tool.Any>>(
  content: readonly Response.Part<T, "deferred">[],
) {
  const parts: MessagePart[] = [];
  for (const part of content) {
    if (part.type === "text") parts.push({ type: "text", text: part.text });
    if (part.type === "tool-call") {
      const { id, name, params } = part;
      parts.push({ type: "tool-call", id, name, params });
    }
  }
  return parts;
}

function tokens(usage: Response.Usage) {
  return { input: usage.inputTokens.total, output: usage.outputTokens.total };
}

function tokenBudget(limits: Scenario["limits"]) {
  let input = 0;
  let output = 0;
  return (usage: ReturnType<typeof tokens>) => {
    input += usage.input ?? Infinity;
    output += usage.output ?? Infinity;
    return input < limits.input && output < limits.output;
  };
}

export function execute(scenario: Scenario, system: Interface, record: RecordEntry) {
  return Effect.gen(function* () {
    const tools = system.tools.map(({ name, description, inputSchema }) =>
      Tool.dynamic(name, { description, parameters: inputSchema }),
    );
    const toolkit = Toolkit.make(...tools);
    record("INTERFACE", { instructions: system.instructions, tools: system.tools });
    let prompt = Prompt.make([
      { role: "system", content: system.instructions },
      { role: "user", content: scenario.task },
    ]);
    let step = 0;
    const withinBudget = tokenBudget(scenario.limits);
    for (let turn = 1; turn <= scenario.limits.turns; turn++) {
      const reply = yield* LanguageModel.generateText({
        prompt,
        toolkit,
        disableToolCallResolution: true,
        toolCallValidation: "deferred",
      });
      const parts = messageParts(reply.content);
      const actions = parts.filter((part) => part.type === "tool-call");
      const usage = tokens(reply.usage);
      record(`TURN${turn}`, { parts, finish: reply.finishReason, usage });
      if (!withinBudget(usage)) return yield* Effect.fail(new Error("Run token limit reached"));
      prompt = Prompt.concat(prompt, Prompt.fromResponseParts(reply.content));
      if (reply.finishReason === "stop" && !actions.length && reply.text.trim()) {
        record("PLAN", reply.text);
        return yield* reflect(prompt, scenario.followup, record, withinBudget);
      }
      if (reply.finishReason !== "tool-calls" || !actions.length)
        return yield* Effect.fail(new Error("Incomplete actor turn"));
      const results = yield* performActions(system, actions, step, record);
      step += results.length;
      prompt = Prompt.concat(prompt, Prompt.make([{ role: "tool", content: results }]));
    }
    return yield* Effect.fail(new Error("Turn limit reached"));
  });
}

function performActions(
  system: Interface,
  actions: Action[],
  previous: number,
  record: RecordEntry,
) {
  return Effect.gen(function* () {
    const results: Prompt.ToolResultPart[] = [];
    for (const { id: callId, name, params } of actions) {
      const action = { id: callId, name, params };
      const id = `STEP${previous + results.length + 1}` as const;
      record(id, action);
      const result = yield* system.perform(action);
      record(id, { ...action, ...result });
      results.push(
        Prompt.makePart("tool-result", {
          id: action.id,
          name: action.name,
          isFailure: result.isError,
          result: result.feedback,
          providerExecuted: false,
        }),
      );
    }
    return results;
  });
}

function reflect(
  history: Prompt.Prompt,
  followup: string,
  record: RecordEntry,
  withinBudget: ReturnType<typeof tokenBudget>,
) {
  return Effect.gen(function* () {
    const prompt = Prompt.concat(history, Prompt.make(followup));
    const reply = yield* LanguageModel.generateText({ prompt });
    const usage = tokens(reply.usage);
    record("REFLECTION", {
      text: reply.text,
      finish: reply.finishReason,
      usage,
    });
    if (!withinBudget(usage)) return yield* Effect.fail(new Error("Run token limit reached"));
    if (reply.finishReason !== "stop" || !reply.text.trim())
      return yield* Effect.fail(new Error("Incomplete reflection"));
    return record("REF", reply.text);
  });
}
export { discover } from "./mcp.ts";
