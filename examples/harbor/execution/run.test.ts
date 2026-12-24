import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Schema } from "effect";
import { afterEach, expect, onTestFinished, test, vi } from "vite-plus/test";
import { collect } from "./run.ts";
import { actor, calls, create, saved, stop, text } from "./testing.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

type Turns = Parameters<typeof actor>;

async function completeRun(...turns: Turns) {
  using dir = mkdtempDisposableSync(join(tmpdir(), "run-"));
  const requests = actor(...turns);
  const { records } = await collect(dir.path);
  return { requests, records };
}

async function interruptedRun(error: string, ...turns: Turns) {
  using dir = mkdtempDisposableSync(join(tmpdir(), "run-"));
  const requests = actor(...turns);
  await expect(collect(dir.path)).rejects.toThrow(error);
  return { requests, records: saved(dir.path) };
}

const planning: Turns = [
  calls(text("I'll start a draft."), create),
  stop("I've included two issues."),
  stop("I forgot to assign them."),
];

function expectSavedDraft(records: unknown) {
  expect(records).toHaveProperty(
    ["R1.AFTER", "cycles"],
    expect.arrayContaining([expect.objectContaining({ id: "cycle-14", issueIds: [] })]),
  );
}

test("the first request gives the actor the task, the simulated date and Harbor's tools", async () => {
  const { requests } = await completeRun(...planning);

  expect(requests[0]).toContain("capacity of 30");
  expect(requests[0]).toContain("2027-05-14");
  expect(requests[0]).toContain("create_cycle");
});

test("the actor never sees the Investigation Goal, an overlooked issue or the key", async () => {
  const { requests } = await completeRun(...planning);

  expect(requests.join("")).not.toMatch(/PLT-43|Investigation Goal|test-key/);
});

test("Harbor's Feedback reaches the actor in the next request", async () => {
  const { requests } = await completeRun(...planning);

  expect(requests[1]).toContain("cycle-14");
});

test("the actor is asked to reflect only after the handoff, without tools", async () => {
  const { requests } = await completeRun(...planning);

  expect(requests).toHaveLength(3);
  expect(requests[1]).not.toContain("Thinking back");
  expect(requests[2]).toContain("Thinking back");
  expect(requests[2]).not.toContain('"tools":');
});

test("a Step keeps the Action, Harbor's response and the Feedback", async () => {
  const { records } = await completeRun(...planning);

  expect(records["R1.STEP1"]).toMatchObject({
    state: "responded",
    name: "create_cycle",
    params: create.input,
    response: { structuredContent: { id: "cycle-14" } },
  });
  expect(records["R1.STEP1"]).toHaveProperty("feedback", expect.stringContaining("cycle-14"));
});

test("a finished Run keeps the handoff separate from the reflection", async () => {
  const { records } = await completeRun(...planning);

  expect(records).toMatchObject({
    "R1.PLAN": "I've included two issues.",
    "R1.REF": "I forgot to assign them.",
    "R1.STATUS": "finished",
  });
});

test("snapshots show Harbor before and after the actor saved a draft", async () => {
  const { records } = await completeRun(...planning);

  expect(JSON.stringify(records["R1.BEFORE"])).not.toContain("cycle-14");
  expectSavedDraft(records);
});

test("the saved Records are the ones passed on for Analysis", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "run-"));
  actor(...planning);

  const { records } = await collect(dir.path);

  expect(saved(dir.path)).toEqual(records);
});

test("Records never contain the key", async () => {
  const { records } = await completeRun(...planning);

  expect(JSON.stringify(records)).not.toContain("test-key");
});

const truncated = { content: [{ ...create, id: "again" }], stop_reason: "max_tokens" };

test("a truncated turn interrupts the Run and keeps the work before it", async () => {
  const { records } = await interruptedRun("Incomplete actor turn", calls(create), truncated);

  expect(records).toMatchObject({
    "R1.STATUS": "interrupted",
    "R1.INTERRUPTION": "incomplete-turn",
    "R1.TURN2": { finish: "length" },
  });
  expectSavedDraft(records);
});

test("an Action in a truncated turn is never performed", async () => {
  const { records } = await interruptedRun("Incomplete actor turn", calls(create), truncated);

  expect(JSON.stringify(records)).not.toContain("cycle-15");
});

const failedLookup = {
  id: "read",
  type: "tool_use",
  name: "get_issue",
  input: { issueId: "missing" },
};
const recovery: Turns = [calls(failedLookup, create), stop("Done"), stop("Recovered")];

test("failed and successful Actions are recorded in order", async () => {
  const { records } = await completeRun(...recovery);

  expect(records).toMatchObject({
    "R1.STEP1": { id: "read", isError: true },
    "R1.STEP2": { id: "create", isError: false },
  });
  expect(records["R1.STEP1"]).toHaveProperty("feedback", expect.stringContaining("Unknown issue"));
});

test("the actor sees why an Action failed and can still finish the Run", async () => {
  const { requests, records } = await completeRun(...recovery);

  expect(requests[1]).toContain("Unknown issue");
  expect(records["R1.STATUS"]).toBe("finished");
});

test("stops before the next request when the Run reaches its token limit", async () => {
  const expensive = { ...calls(create), usage: { input_tokens: 190000, output_tokens: 1 } };

  const { requests, records } = await interruptedRun(
    "limit",
    expensive,
    expensive,
    expensive,
    stop("done"),
    stop("fine"),
  );

  expect(requests).toHaveLength(3);
  expect(records).toMatchObject({ "R1.STATUS": "interrupted", "R1.INTERRUPTION": "token-limit" });
});

test.each([undefined, "", "  "])(
  "refuses to use the default Anthropic key when the Friction key is %j",
  async (value) => {
    using dir = mkdtempDisposableSync(join(tmpdir(), "missing-"));
    const requests = actor();
    vi.stubEnv("ANTHROPIC_API_KEY", "default-test-key");
    vi.stubEnv("FRICTION_ANTHROPIC_API_KEY", value);
    await expect(collect(dir.path)).rejects.toThrow("FRICTION_ANTHROPIC_API_KEY");
    expect(requests).toHaveLength(0);
  },
);

test("authenticates planning and reflection with the Friction key only", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "credentials-"));
  actor(stop("Done"), stop("Fine"));
  vi.stubEnv("ANTHROPIC_API_KEY", "default-test-key");
  using requests = vi.spyOn(globalThis, "fetch");

  await collect(dir.path);
  expect(
    requests.mock.calls.map(([, init]) => new Headers(init?.headers).get("x-api-key")),
  ).toEqual(["test-key", "test-key"]);
});

const truncatedReflection: Turns = [
  stop("No draft"),
  { content: [text("Partial answer")], stop_reason: "max_tokens" },
];

test("a truncated reflection interrupts the Run and keeps the handoff", async () => {
  const { records } = await interruptedRun("Incomplete reflection", ...truncatedReflection);

  expect(records).toMatchObject({
    "R1.PLAN": "No draft",
    "R1.STATUS": "interrupted",
    "R1.INTERRUPTION": "incomplete-reflection",
  });
});

test("a truncated reflection is kept without passing for a complete one", async () => {
  const { records } = await interruptedRun("Incomplete reflection", ...truncatedReflection);

  expect(records).toMatchObject({
    "R1.REFLECTION": { finish: "length", text: "Partial answer" },
  });
  expect(records).not.toHaveProperty(["R1.REF"]);
});

test("a reflection that crosses the token limit remains available as partial evidence", async () => {
  const expensive = { ...calls(create), usage: { input_tokens: 185000, output_tokens: 1 } };
  const reflection = { ...stop("Reflection"), usage: { input_tokens: 190000, output_tokens: 1 } };

  const { records } = await interruptedRun(
    "limit",
    expensive,
    expensive,
    stop("Finished"),
    reflection,
  );

  expect(records).toMatchObject({
    "R1.REFLECTION": { text: "Reflection" },
    "R1.STATUS": "interrupted",
  });
});

test("a provider error interrupts the Run without revealing its details or the key", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "failure-"));
  vi.stubEnv("FRICTION_ANTHROPIC_API_KEY", "test-key");
  const error = { type: "invalid_request_error", message: "private details" };
  vi.stubGlobal("fetch", async () => Response.json({ type: "error", error }, { status: 400 }));

  await expect(collect(dir.path)).rejects.toThrow(
    /^Actor request failed \(effect\/ai\/AiError\/InvalidRequestError\)$/,
  );

  const records = saved(dir.path);
  expect(records).toMatchObject({ "R1.STATUS": "interrupted", "R1.INTERRUPTION": "provider" });
  expect(JSON.stringify(records)).not.toMatch(/private details|test-key/);
});

test("an already cancelled collection saves the interruption without contacting the actor", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "cancel-"));
  const requests = actor();

  await expect(collect(dir.path, 5, AbortSignal.abort())).rejects.toThrow("Run cancelled");

  expect(requests).toHaveLength(0);
  const records = saved(dir.path);
  expect(records).toMatchObject({ "R1.STATUS": "interrupted", "R1.INTERRUPTION": "cancelled" });
  expect(records).not.toHaveProperty(["R1.REQUEST1"]);
  expect(records).not.toHaveProperty(["R2.BEFORE"]);
});

test("cancelling during Run setup prevents the first actor request", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "cancel-"));
  const requests = actor();
  const controller = new AbortController();

  const collection = collect(dir.path, 5, controller.signal);
  controller.abort();

  await expect(collection).rejects.toThrow("Run cancelled");
  expect(requests).toHaveLength(0);
  expect(saved(dir.path)).toHaveProperty(["R1.INTERRUPTION"], "cancelled");
});

function neverRespond(init?: RequestInit) {
  return new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
  });
}

async function cancelSecondRequest() {
  using dir = mkdtempDisposableSync(join(tmpdir(), "cancel-"));
  const controller = new AbortController();
  actor(calls(create));
  const respond = globalThis.fetch;
  const secondRequest = Promise.withResolvers<RequestInit | undefined>();
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockImplementationOnce(respond)
    .mockImplementationOnce((_url, init) => {
      secondRequest.resolve(init);
      return neverRespond(init);
    });
  vi.stubGlobal("fetch", fetch);

  const collection = collect(dir.path, 5, controller.signal);
  const request = await secondRequest.promise;
  const checkpoint = saved(dir.path);
  controller.abort();
  await expect(collection).rejects.toThrow("Run cancelled");

  return { request, checkpoint, records: saved(dir.path) };
}

test("each Step is saved before the actor's next request", async () => {
  const { checkpoint } = await cancelSecondRequest();

  expect(checkpoint).toHaveProperty(["R1.STEP1", "name"], "create_cycle");
});

test("cancelling an active Run aborts its request", async () => {
  const { request } = await cancelSecondRequest();

  expect(request?.signal?.aborted).toBe(true);
});

test("cancelling an active Run keeps the work so far", async () => {
  const { records } = await cancelSecondRequest();

  expect(records).toMatchObject({
    "R1.STATUS": "interrupted",
    "R1.INTERRUPTION": "cancelled",
  });
  expectSavedDraft(records);
});

test("cancelling an active Run skips the Runs after it", async () => {
  const { records } = await cancelSecondRequest();

  expect(records).not.toHaveProperty(["R2.BEFORE"]);
});

const unknownAction = { ...create, id: "unknown", name: "publish_cycle" };
const blocked: Turns = [calls(unknownAction), calls(create), stop("Draft"), stop("Recovered")];

test("an unknown Action is recorded as Friction's intervention, not Harbor's Feedback", async () => {
  const { records } = await completeRun(...blocked);

  expect(records["R1.STEP1"]).toMatchObject({
    name: "publish_cycle",
    state: "blocked",
    reason: "unknown-tool",
    isError: true,
    intervention: "Friction blocked this action.",
  });
  expect(records["R1.STEP1"]).not.toHaveProperty("response");
  expect(records["R1.STEP1"]).not.toHaveProperty("feedback");
});

test("the actor learns that an Action was blocked and can still finish the Run", async () => {
  const { requests, records } = await completeRun(...blocked);

  expect(requests[1]).toContain("Friction blocked this action.");
  expect(records).toMatchObject({
    "R1.STEP2": { name: "create_cycle", isError: false },
    "R1.STATUS": "finished",
  });
});

test("each turn records the tokens it used", async () => {
  const { records } = await completeRun(...planning);

  expect(records["R1.TURN1"]).toMatchObject({ usage: { input: 100, output: 10 } });
});

test("the turn preserves where each proposed Action appeared in the actor's message", async () => {
  const { records } = await completeRun(
    calls(text("First"), create, text("Then")),
    stop("Done"),
    stop("Fine"),
  );

  expect(records["R1.TURN1"]).toMatchObject({
    parts: [
      text("First"),
      { type: "tool-call", name: "create_cycle", id: "create", params: create.input },
      text("Then"),
    ],
  });
});

test("each turn and the reflection name the request they answered", async () => {
  const { records } = await completeRun(...planning);

  expect(records).toMatchObject({
    "R1.TURN1": { request: "R1.REQUEST1" },
    "R1.TURN2": { request: "R1.REQUEST2" },
    "R1.REFLECTION": { request: "R1.REQUEST3" },
  });
});

const readRequest = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.JsonObject));

test("request settings are recorded as sent, without the conversation", async () => {
  const { requests, records } = await completeRun(...planning);

  expect(requests).toHaveLength(3);
  for (const [i, request] of requests.entries()) {
    const { messages: _conversation, ...settings } = readRequest(request);
    expect(records[`R1.REQUEST${i + 1}`]).toEqual(settings);
  }
});

test("Records distinguish the tools Harbor advertised from those sent to the model", async () => {
  const { records } = await completeRun(...planning);

  expect(records["R1.INTERFACE"]).toHaveProperty(["tools", 0, "inputSchema"]);
  expect(records["R1.REQUEST1"]).toHaveProperty(["tools", 0, "strict"], true);
  expect(records["R1.REQUEST3"]).not.toHaveProperty("tools");
});

test("Records include the limits on each Run", async () => {
  const { records } = await completeRun(...planning);

  expect(records["LIMITS"]).toMatchObject({ timeoutMs: 300_000, maxOutputPerRequest: 2048 });
});

test("times out an unanswered actor request and preserves its Context", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "timeout-"));
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  onTestFinished(() => {
    vi.useRealTimers();
  });
  vi.stubEnv("FRICTION_ANTHROPIC_API_KEY", "test-key");
  const started = Promise.withResolvers<void>();
  vi.stubGlobal("fetch", (_url: string, init: RequestInit) => {
    started.resolve();
    return neverRespond(init);
  });

  await Promise.all([
    expect(collect(dir.path)).rejects.toThrow("Run timed out"),
    started.promise.then(() => vi.advanceTimersByTimeAsync(300_000)),
  ]);

  expect(saved(dir.path)).toMatchObject({
    "R1.STATUS": "interrupted",
    "R1.INTERRUPTION": "timeout",
    "R1.REQUEST1": { max_tokens: 2048 },
  });
});
