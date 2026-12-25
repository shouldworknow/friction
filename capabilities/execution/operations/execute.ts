import { Effect, Schema } from "effect";
import { LanguageModel, Prompt, Tool, Toolkit, type Response } from "effect/ai";
import {
  RunInterrupted,
  interpretTurn,
  remainingTokens,
  type Action,
  type ActionResult,
  type Blocked,
  type MessagePart,
  type Reflection,
  type Response as SystemResponse,
  type Scenario,
  type Step,
  type Tokens,
  type Turn,
} from "../core/run.ts";

export type Interface = {
  instructions: string;
  tools: readonly {
    name: string;
    description?: string | undefined;
    inputSchema: Record<string, unknown>;
  }[];
  perform: (
    tool: string,
    params: Schema.JsonObject,
  ) => Effect.Effect<SystemResponse, RunInterrupted>;
};

export type Recorder = {
  turn(number: number, turn: Turn): void;
  step(number: number, step: Step): void;
  handoff(text: string): void;
  reflection(reflection: Reflection): void;
};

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

function block(reason: Blocked["reason"], intervention: string): Effect.Effect<Blocked> {
  return Effect.succeed({ state: "blocked", reason, intervention, isError: true });
}

type Permit = (tool: string) => boolean;

function perform(
  system: Interface,
  permits: Permit,
  { name, params }: Action,
): Effect.Effect<ActionResult, RunInterrupted> {
  if (!system.tools.some((tool) => tool.name === name))
    return block("unknown-tool", "Friction blocked this action.");
  if (!permits(name)) return block("permission", "Friction blocked this action.");
  if (!Schema.is(Schema.JsonObject)(params))
    return block(
      "invalid-arguments",
      "Friction blocked this action. Its arguments must be a JSON object.",
    );
  return system.perform(name, params);
}

function performActions(
  system: Interface,
  permits: Permit,
  actions: readonly Action[],
  previous: number,
  record: Recorder,
) {
  return Effect.gen(function* () {
    const results: Prompt.ToolResultPart[] = [];
    for (const action of actions) {
      const number = previous + results.length + 1;
      record.step(number, { ...action, state: "attempted" });
      const result = yield* perform(system, permits, action);
      record.step(number, { ...action, ...result });

      results.push(
        Prompt.makePart("tool-result", {
          id: action.id,
          name: action.name,
          isFailure: result.isError,
          result: result.state === "blocked" ? result.intervention : result.feedback,
          providerExecuted: false,
        }),
      );
    }
    return results;
  });
}

type HandedOff = { readonly history: Prompt.Prompt; readonly budget: Tokens };

/** Asks the Actor a question about the Run that it has just handed off. */
export function reflect({ history, budget }: HandedOff, question: string, record: Recorder) {
  return Effect.gen(function* () {
    const prompt = Prompt.concat(history, Prompt.make(question));
    const reply = yield* LanguageModel.generateText({ prompt });
    const usage = tokens(reply.usage);
    record.reflection({ text: reply.text, finish: reply.finishReason, usage });

    yield* Effect.fromResult(remainingTokens(budget, usage));
    if (reply.finishReason !== "stop" || !reply.text.trim())
      return yield* Effect.fail(new RunInterrupted("incomplete-reflection"));
    return reply.text;
  });
}

/** Lets the Actor work on the task until it hands off, within the limits. */
export function execute(scenario: Scenario, system: Interface, record: Recorder, permits: Permit) {
  return Effect.gen(function* () {
    const tools = system.tools.map(({ name, description, inputSchema }) =>
      Tool.dynamic(name, { description, parameters: inputSchema }),
    );
    const toolkit = Toolkit.make(...tools);
    let prompt = Prompt.make([
      { role: "system", content: system.instructions },
      { role: "user", content: scenario.task },
    ]);

    let steps = 0;
    let budget: Tokens = scenario.limits;
    for (let number = 1; number <= scenario.limits.turns; number++) {
      const reply = yield* LanguageModel.generateText({
        prompt,
        toolkit,
        disableToolCallResolution: true,
        toolCallValidation: "deferred",
      });
      const turn = {
        parts: messageParts(reply.content),
        finish: reply.finishReason,
        usage: tokens(reply.usage),
      };
      record.turn(number, turn);

      budget = yield* Effect.fromResult(remainingTokens(budget, turn.usage));

      prompt = Prompt.concat(prompt, Prompt.fromResponseParts(reply.content));
      const next = interpretTurn(turn);
      if (next.kind === "incomplete")
        return yield* Effect.fail(new RunInterrupted("incomplete-turn"));
      if (next.kind === "handoff") {
        record.handoff(next.text);
        return { history: prompt, budget };
      }

      const results = yield* performActions(system, permits, next.actions, steps, record);
      steps += results.length;
      prompt = Prompt.concat(prompt, Prompt.make([{ role: "tool", content: results }]));
    }
    return yield* Effect.fail(new RunInterrupted("turn-limit"));
  });
}
