import { readFileSync } from "node:fs";
import { AnthropicClient, AnthropicLanguageModel } from "@effect/ai-anthropic";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { Cause, Effect, Redacted, type Schema } from "effect";
import { AiError } from "effect/ai";
import { FetchHttpClient } from "effect/http";
import { discover, execute, RunInterrupted } from "@friction/execution";
import { createHarbor } from "../server/src/server.ts";
import { followup } from "../scenarios/cycle-planning.ts";
import { recordRun, complete } from "./records.ts";

const model = "claude-haiku-4-5-20251001";
const limits = { turns: 40, input: 550000, output: 32000 };
const task = readFileSync(
  new URL("../scenarios/cycle-planning.md", import.meta.url),
  "utf8",
).trim();

function interruption(error: unknown, signal?: AbortSignal) {
  if (signal?.aborted) return { reason: "cancelled", error: new Error("Run cancelled") } as const;
  if (error instanceof RunInterrupted) return { reason: error.reason, error };
  if (Cause.isTimeoutError(error))
    return { reason: "timeout", error: new Error("Run timed out") } as const;
  if (AiError.isAiError(error)) {
    return {
      reason: "provider",
      error: new Error("Actor request failed (" + error.reason.name + ")"),
    } as const;
  }
  return {
    reason: "infrastructure",
    error: new Error("Run interrupted by infrastructure failure"),
  } as const;
}

async function run(
  key: string,
  signal: AbortSignal | undefined,
  records: ReturnType<typeof recordRun>,
) {
  const { server, snapshot } = createHarbor();
  const client = new Client({ name: "friction", version: "1" });
  const [planner, environment] = InMemoryTransport.createLinkedPair();

  records.start(snapshot());
  try {
    await server.connect(environment);
    await client.connect(planner);
    const system = await discover(client, () => true);
    records.discovered(system);

    const program = execute({ task, followup, limits }, system, records.actor).pipe(
      Effect.provide(AnthropicLanguageModel.layer({ model, config: { max_tokens: 2048 } })),
      Effect.provide(AnthropicClient.layer({ apiKey: Redacted.make(key) })),
      Effect.provide(FetchHttpClient.layer),
      Effect.timeout("5 minutes"),
    );
    const reflection = await Effect.runPromise(program, { signal });
    records.finish(snapshot(), reflection);
  } catch (error) {
    const failure = interruption(error, signal);
    records.interrupt(snapshot(), failure.reason);
    throw failure.error;
  } finally {
    await client.close();
  }
}

export async function collect(dir: string, count: 1 | 5 = 1, signal?: AbortSignal) {
  const key = process.env["FRICTION_ANTHROPIC_API_KEY"]?.trim();
  if (!key) throw new Error("Set FRICTION_ANTHROPIC_API_KEY to run Harbor.");

  const records: Record<string, Schema.Json> = {
    TASK: task,
    FOLLOWUP: followup,
    MODEL: model,
    LIMITS: limits,
  };

  for (let n = 1; n <= count; n++) {
    await run(key, signal, recordRun(dir, records, n));
  }

  complete(dir, count);
  return { records, count };
}
