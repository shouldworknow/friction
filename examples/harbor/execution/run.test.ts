import { mkdtempDisposableSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Schema } from "effect";
import { afterEach, expect, test, vi } from "vite-plus/test";
import { collect } from "./run.ts";
import { actor, calls, create, saved, stop, text } from "./testing.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test("records what the actor saw separately from the saved plan and reflection", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "run-"));
  const requests = actor(
    { content: [text("I'll start a draft."), create], stop_reason: "tool_use" },
    { content: [text("I've included two issues.")], stop_reason: "end_turn" },
    { content: [text("I forgot to assign them.")], stop_reason: "end_turn" },
  );

  const input = await collect(dir.path);

  expect(requests).toHaveLength(3);
  expect(requests[0]).toContain("capacity of 30");
  expect(requests[0]).toContain("2027-05-14");
  expect(requests[0]).toContain("create_cycle");
  expect(requests.join("")).not.toMatch(/PLT-43|Investigation Goal|test-key/);
  expect(requests[1]).toContain("cycle-14");
  expect(requests[1]).not.toContain("Thinking back");
  expect(requests[2]).toContain("Thinking back");
  expect(requests[2]).not.toContain('"tools":');
  expect(JSON.stringify(input.records)).not.toContain("test-key");

  expect(input.records).toMatchObject({
    "R1.STEP1": {
      state: "responded",
      name: "create_cycle",
      params: create.input,
      response: { structuredContent: { id: "cycle-14" } },
    },
    "R1.PLAN": "I've included two issues.",
    "R1.REF": "I forgot to assign them.",
    "R1.STATUS": "finished",
  });
  expect(input.records["R1.STEP1"]).toHaveProperty("feedback", expect.stringContaining("cycle-14"));
  expect(input.records["R1.AFTER"]).toHaveProperty(
    "cycles",
    expect.arrayContaining([expect.objectContaining({ id: "cycle-14", issueIds: [] })]),
  );
  expect(JSON.stringify(input.records["R1.BEFORE"])).not.toContain("cycle-14");
  expect(JSON.parse(readFileSync(join(dir.path, "records.json"), "utf8"))).toEqual(input.records);
});

test("preserves partial work when a later turn is truncated and never executes the partial request", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "partial-"));
  actor(calls(create), { content: [{ ...create, id: "again" }], stop_reason: "max_tokens" });

  await expect(collect(dir.path)).rejects.toThrow("Incomplete actor turn");

  expect(saved(dir.path)).toHaveProperty(["R1.INTERRUPTION"], "incomplete-turn");
  expect(saved(dir.path)).toMatchObject({
    "R1.STATUS": "interrupted",
    "R1.TURN2": { finish: "length" },
  });
  expect(saved(dir.path)).toHaveProperty(
    ["R1.AFTER", "cycles"],
    expect.arrayContaining([expect.objectContaining({ id: "cycle-14" })]),
  );
  expect(JSON.stringify(saved(dir.path))).not.toContain("cycle-15");
});

test("records failed and successful calls in order and lets the actor recover", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "recover-"));
  const requests = actor(
    calls(
      { id: "read", type: "tool_use", name: "get_issue", input: { issueId: "missing" } },
      create,
    ),
    stop("Done"),
    stop("Recovered"),
  );

  const { records } = await collect(dir.path);

  expect(records).toMatchObject({
    "R1.STEP1": { id: "read", isError: true },
    "R1.STEP2": { id: "create", isError: false },
    "R1.STATUS": "finished",
  });
  expect(records["R1.STEP1"]).toHaveProperty("feedback", expect.stringContaining("Unknown issue"));
  expect(requests[1]).toContain("Unknown issue");
});

test("stops before the next request when the Run reaches its token limit", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "budget-"));
  const expensive = { ...calls(create), usage: { input_tokens: 190000, output_tokens: 1 } };
  const requests = actor(expensive, expensive, expensive, stop("done"), stop("fine"));

  await expect(collect(dir.path)).rejects.toThrow("limit");

  expect(saved(dir.path)).toHaveProperty(["R1.INTERRUPTION"], "token-limit");

  expect(requests).toHaveLength(3);
  expect(saved(dir.path)).toHaveProperty(["R1.STATUS"], "interrupted");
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

test("keeps the handoff and distinguishes a truncated reflection", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "reflection-"));
  actor(stop("No draft"), { content: [text("Partial answer")], stop_reason: "max_tokens" });

  await expect(collect(dir.path)).rejects.toThrow("Incomplete reflection");

  expect(saved(dir.path)).toHaveProperty(["R1.INTERRUPTION"], "incomplete-reflection");
  expect(saved(dir.path)).toMatchObject({
    "R1.PLAN": "No draft",
    "R1.REFLECTION": { finish: "length", text: "Partial answer" },
    "R1.STATUS": "interrupted",
  });
  expect(saved(dir.path)).not.toHaveProperty(["R1.REF"]);
});

test("records an interruption without leaking a provider error to the terminal or Records", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "failure-"));
  vi.stubEnv("FRICTION_ANTHROPIC_API_KEY", "test-key");
  vi.stubGlobal("fetch", async () =>
    Response.json(
      { type: "error", error: { type: "invalid_request_error", message: "private details" } },
      { status: 400 },
    ),
  );

  await expect(collect(dir.path)).rejects.toThrow(/^Actor request failed/);

  expect(saved(dir.path)).toHaveProperty(["R1.INTERRUPTION"], "provider");
  expect(saved(dir.path)).toHaveProperty(["R1.STATUS"], "interrupted");
  expect(JSON.stringify(saved(dir.path))).not.toMatch(/private details|test-key/);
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

test("cancelling an active Run keeps the last write and skips subsequent Runs", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "cancel-"));
  const controller = new AbortController();
  actor(calls(create));
  const respond = globalThis.fetch;
  const started = Promise.withResolvers<RequestInit | undefined>();
  vi.stubGlobal(
    "fetch",
    vi
      .fn<typeof fetch>()
      .mockImplementationOnce(respond)
      .mockImplementationOnce((_url, init) => {
        started.resolve(init);
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
        });
      }),
  );

  const collection = collect(dir.path, 5, controller.signal);
  const request = await started.promise;
  const checkpoint = saved(dir.path);
  controller.abort();

  await expect(collection).rejects.toThrow("Run cancelled");
  expect(request?.signal?.aborted).toBe(true);
  expect(saved(dir.path)).toHaveProperty(["R1.INTERRUPTION"], "cancelled");
  expect(saved(dir.path)).toHaveProperty(["R1.STATUS"], "interrupted");
  expect(saved(dir.path)).toHaveProperty(
    ["R1.AFTER", "cycles"],
    expect.arrayContaining([expect.objectContaining({ id: "cycle-14" })]),
  );
  expect(checkpoint).toHaveProperty(["R1.STEP1", "name"], "create_cycle");
  expect(saved(dir.path)).not.toHaveProperty(["R2.BEFORE"]);
});

test("a reflection that crosses the token limit remains available as partial evidence", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "usage-"));
  const expensive = { ...calls(create), usage: { input_tokens: 185000, output_tokens: 1 } };
  actor(expensive, expensive, stop("Finished"), {
    ...stop("Reflection"),
    usage: { input_tokens: 190000, output_tokens: 1 },
  });

  await expect(collect(dir.path)).rejects.toThrow("limit");

  expect(saved(dir.path)).toHaveProperty(["R1.REFLECTION", "text"], "Reflection");
  expect(saved(dir.path)).toHaveProperty(["R1.STATUS"], "interrupted");
});

test("keeps an unknown Action in the conversation, blocks it locally and lets the actor recover", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "blocked-"));
  const unknown = { ...create, id: "unknown", name: "publish_cycle" };
  const requests = actor(calls(unknown), calls(create), stop("Draft"), stop("Recovered"));

  const { records } = await collect(dir.path);

  expect(records).toMatchObject({
    "R1.TURN1": { usage: { input: 100, output: 10 } },
    "R1.STEP1": { name: "publish_cycle", state: "blocked", reason: "unknown-tool", isError: true },
    "R1.STEP2": { name: "create_cycle", isError: false },
    "R1.STATUS": "finished",
  });
  expect(records["R1.STEP1"]).not.toHaveProperty("response");
  expect(records["R1.STEP1"]).toHaveProperty("intervention", "Friction blocked this action.");
  expect(records["R1.STEP1"]).not.toHaveProperty("feedback");
  expect(requests[1]).toContain("Friction blocked this action.");
});

test("the turn preserves where each proposed Action appeared in the actor's message", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "order-"));
  actor(calls(text("First"), create, text("Then")), stop("Done"), stop("Fine"));

  const { records } = await collect(dir.path);

  expect(records["R1.TURN1"]).toMatchObject({
    parts: [
      text("First"),
      { type: "tool-call", name: "create_cycle", id: "create", params: create.input },
      text("Then"),
    ],
  });
});

test("links each turn and the reflection to what the actor was offered after adaptation", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "context-"));
  const requests = actor(calls(create), stop("Done"), stop("Fine"));

  const { records } = await collect(dir.path);

  expect(records["LIMITS"]).toMatchObject({ timeoutMs: 300000, maxOutputPerRequest: 2048 });
  expect(records["R1.INTERFACE"]).toHaveProperty(["tools", 0, "inputSchema"]);
  expect(records["R1.REQUEST1"]).toHaveProperty(["tools", 0, "strict"], true);

  expect(records["R1.TURN1"]).toHaveProperty("request", "R1.REQUEST1");
  expect(records["R1.TURN2"]).toHaveProperty("request", "R1.REQUEST2");
  expect(records["R1.REFLECTION"]).toHaveProperty("request", "R1.REQUEST3");

  const readRequest = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.JsonObject));
  for (const [i, request] of requests.entries()) {
    const { messages: _history, ...settings } = readRequest(request);
    expect(records[`R1.REQUEST${i + 1}`]).toEqual(settings);
  }
  expect(records["R1.REQUEST3"]).not.toHaveProperty("tools");
  expect(JSON.stringify(saved(dir.path))).not.toContain("test-key");
});

test("times out an unanswered actor request and preserves its Context", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "timeout-"));
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  try {
    vi.stubEnv("FRICTION_ANTHROPIC_API_KEY", "test-key");
    const started = Promise.withResolvers<void>();
    vi.stubGlobal(
      "fetch",
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => reject(new Error("aborted")));
          started.resolve();
        }),
    );

    await Promise.all([
      expect(collect(dir.path)).rejects.toThrow("Run timed out"),
      started.promise.then(() => vi.advanceTimersByTimeAsync(300_000)),
    ]);

    expect(saved(dir.path)).toMatchObject({
      "R1.STATUS": "interrupted",
      "R1.INTERRUPTION": "timeout",
      "R1.REQUEST1": { max_tokens: 2048 },
    });
  } finally {
    vi.useRealTimers();
  }
});
