import { readFileSync } from "node:fs";
import { AnthropicClient, AnthropicLanguageModel } from "@effect/ai-anthropic";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { Effect, Redacted, Schema } from "effect";
import { AiError } from "effect/ai";
import { FetchHttpClient } from "effect/http";
import { discover, execute, type Recorder, type Interface } from "@friction/execution";
import { createHarbor } from "../server/src/server.ts";
import { followup } from "../scenarios/cycle-planning.ts";
import type { HarborState } from "../server/src/model.ts";
import { checkpoint, complete } from "./records.ts";

const model = "claude-haiku-4-5-20251001";
const limits = { turns: 40, input: 550000, output: 32000 };
const task = readFileSync(
  new URL("../scenarios/cycle-planning.md", import.meta.url),
  "utf8",
).trim();

const readJson = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Json));

type RunRecord =
  | ["INTERFACE", Pick<Interface, "instructions" | "tools">]
  | ["PLAN" | "REF", string]
  | [`TURN${number}`, Parameters<Recorder["turn"]>[1]]
  | [`STEP${number}`, Parameters<Recorder["step"]>[1]]
  | ["REFLECTION", Parameters<Recorder["reflection"]>[0]]
  | ["STATUS", "running" | "finished" | "interrupted"]
  | ["BEFORE" | "AFTER", HarborState];

async function run(
  key: string,
  signal: AbortSignal | undefined,
  record: (...entry: RunRecord) => void,
) {
  const { server, snapshot } = createHarbor();
  const client = new Client({ name: "friction", version: "1" });
  const [planner, environment] = InMemoryTransport.createLinkedPair();

  record("STATUS", "running");
  record("BEFORE", snapshot());

  let finished = false;
  try {
    await server.connect(environment);
    await client.connect(planner);
    const system = await discover(client, () => true);

    record("INTERFACE", { instructions: system.instructions, tools: system.tools });
    const program = execute({ task, followup, limits }, system, {
      turn: (number, turn) => record(`TURN${number}`, turn),
      step: (number, step) => record(`STEP${number}`, step),
      handoff: (text) => record("PLAN", text),
      reflection: (reflection) => record("REFLECTION", reflection),
    }).pipe(
      Effect.provide(AnthropicLanguageModel.layer({ model, config: { max_tokens: 2048 } })),
      Effect.provide(AnthropicClient.layer({ apiKey: Redacted.make(key) })),
      Effect.provide(FetchHttpClient.layer),
      Effect.mapError((error) =>
        AiError.isAiError(error)
          ? new Error("Actor request failed (" + error.reason.name + ")")
          : error,
      ),
      Effect.timeout("5 minutes"),
    );
    const reflection = await Effect.runPromise(program, { signal });
    record("REF", reflection);
    finished = true;
  } catch (error) {
    if (signal?.aborted) throw new Error("Run cancelled", { cause: error });
    throw error;
  } finally {
    try {
      record("AFTER", snapshot());
      record("STATUS", finished ? "finished" : "interrupted");
    } finally {
      await client.close();
    }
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
    await run(key, signal, (id, value) => {
      records["R" + n + "." + id] = readJson(JSON.stringify(value));
      checkpoint(dir, records);
    });
  }

  complete(dir, count);
  return { records, count };
}
