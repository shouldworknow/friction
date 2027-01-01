import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { Cause, Effect, type Schema } from "effect";
import { AiError } from "effect/ai";
import { discover, execute, reflect, RunInterrupted } from "@friction/execution";
import { createHarbor } from "../server/src/server.ts";
import { followup } from "../scenarios/cycle-planning.ts";
import { actorLayer, model, limits } from "./actor.ts";
import { recordRun } from "./records.ts";
import { runTranscript } from "./transcripts.ts";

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
      error: new Error(`Actor request failed (${error.reason.name})`),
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
    const system = await discover(client);
    records.discovered(system);

    const program = execute({ task, limits }, system, records.actor, () => true).pipe(
      Effect.flatMap((handedOff) => reflect(handedOff, followup, records.actor)),
      Effect.provide(actorLayer(key, records.request)),
      Effect.timeout(limits.timeoutMs),
    );
    // Effect can start the first request before it checks the signal.
    signal?.throwIfAborted();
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

/** Performs the Runs one after another, and saves each that finishes as a session to import. */
export async function collect(dir: string, count: 1 | 5 = 1, signal?: AbortSignal) {
  const key = process.env["FRICTION_ANTHROPIC_API_KEY"]?.trim();
  if (!key) throw new Error("Set FRICTION_ANTHROPIC_API_KEY to run Harbor.");

  const records: Record<string, Schema.Json> = {
    TASK: task,
    FOLLOWUP: followup,
    MODEL: model,
    LIMITS: limits,
  };

  const transcripts: string[] = [];
  for (let number = 1; number <= count; number++) {
    await run(key, signal, recordRun(dir, records, number));
    const transcript = join(dir, `run-${number}.jsonl`);
    writeFileSync(transcript, runTranscript(records, number));
    transcripts.push(transcript);
  }
  return { records, transcripts };
}
