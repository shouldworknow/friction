import { Effect } from "effect";
import { LanguageModel, Prompt, Tool, Toolkit, type Response } from "effect/ai";

export type RecordEntry = (id: string, value: unknown) => void;

type Action = { name: string; params: unknown; id: string };
type Feedback = { feedback: string; isError: boolean; response?: unknown };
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
      });
      const actions = reply.toolCalls.map(({ id, name, params }) => ({ id, name, params }));
      const usage = tokens(reply.usage);
      record("TURN" + turn, { text: reply.text, actions, finish: reply.finishReason, usage });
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
    for (const action of actions) {
      const id = "STEP" + (previous + results.length + 1);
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
