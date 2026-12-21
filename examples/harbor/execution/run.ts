import { readFileSync, writeFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import { AnthropicClient, AnthropicLanguageModel } from "@effect/ai-anthropic";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { Effect, Redacted, Schema } from "effect";
import { AiError } from "effect/ai";
import { FetchHttpClient } from "effect/http";
import { discover, execute, type RecordEntry } from "@friction/execution";
import { createHarbor } from "../server/src/server.ts";
import { harbor } from "../analysis/harbor.ts";

const model = "claude-haiku-4-5-20251001";
const limits = { turns: 40, input: 550000, output: 32000 };
const task = readFileSync(
  new URL("../scenarios/cycle-planning.md", import.meta.url),
  "utf8",
).trim();
const followup = harbor.records.FOLLOWUP;
const readJson = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Json));

async function run(key: string, signal: AbortSignal | undefined, record: RecordEntry) {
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
    const program = execute({ task, followup, limits }, system, record).pipe(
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
    await Effect.runPromise(program, { signal });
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
      const tmp = join(dir, "records.tmp");
      writeFileSync(tmp, JSON.stringify(records, null, 2));
      renameSync(tmp, join(dir, "records.json"));
    });
  }
  return {
    goal: harbor.goal,
    runCount: count,
    brief:
      count === 1
        ? "Analyze one fresh Run for the developer of Harbor."
        : "Analyze five independent Runs of one Scenario for the developer of Harbor.",
    recordGuide:
      "TASK is the planning request. Rn identifies a Run. INTERFACE describes the available tools and server instructions. TURN entries contain actor messages and proposed calls. STEP entries show each attempted call in order, the MCP response and the text sent back as feedback. PLAN is the handoff. REF answers FOLLOWUP afterward. BEFORE and AFTER are independent snapshots hidden from the actor. STATUS describes execution, not planning success.",
    records,
  };
}
