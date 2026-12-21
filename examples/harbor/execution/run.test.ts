import { Schema } from "effect";
import {
  mkdtempDisposableSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, expect, test, vi } from "vite-plus/test";
import { analysisCiting, installCodex } from "@friction/analysis/testing";
import { run as analyzeHarbor } from "../analysis/cli.ts";
import { investigate } from "./cli.ts";
import { collect } from "./run.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const create = {
  type: "tool_use",
  id: "create",
  name: "create_cycle",
  input: { teamId: "platform", name: "Proposed", startDate: "2027-05-17", endDate: "2027-05-28" },
};
const text = (value: string) => ({ type: "text", text: value });

function actor(
  ...turns: {
    content: object[];
    stop_reason: string;
    usage?: { input_tokens: number; output_tokens: number };
  }[]
) {
  vi.stubEnv("FRICTION_ANTHROPIC_API_KEY", "test-key");
  const requests: string[] = [];
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    requests.push(await new Response(init.body).text());
    return Response.json({
      id: "msg_" + requests.length,
      role: "assistant",
      type: "message",
      model: "claude-haiku-4-5-20251001",
      stop_sequence: null,
      usage: { input_tokens: 100, output_tokens: 10 },
      ...turns.shift(),
    });
  });
  return requests;
}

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
      name: "create_cycle",
      params: create.input,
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

const stop = (message: string) => ({ content: [text(message)], stop_reason: "end_turn" });
const calls = (...content: object[]) => ({ content, stop_reason: "tool_use" });
function saved(dir: string): unknown {
  return JSON.parse(readFileSync(join(dir, "records.json"), "utf8"));
}

test("preserves partial work when a later turn is truncated and never executes the partial request", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "partial-"));
  actor(calls(create), { content: [{ ...create, id: "again" }], stop_reason: "max_tokens" });
  await expect(collect(dir.path)).rejects.toThrow("Incomplete actor turn");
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
  expect(requests).toHaveLength(3);
  expect(saved(dir.path)).toHaveProperty(["R1.STATUS"], "interrupted");
});

test("starts each of five Runs with fresh Harbor state and no prior conversation", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "five-"));
  const requests = actor(
    ...Array.from({ length: 5 }, () => [
      calls(create),
      stop("Private plan"),
      stop("Private account"),
    ]).flat(),
  );
  const codex = installCodex(dir.path);
  const report = await investigate(["--live", "--five"], dir.path);
  expect(readFileSync(report, "utf8")).toContain("5 Runs ·");
  const { records } = Schema.decodeUnknownSync(Schema.Struct({ records: Schema.JsonObject }))(
    codex.invocation(),
  );
  expect(requests).toHaveLength(15);
  for (let n = 1; n <= 5; n++) {
    expect(requests[(n - 1) * 3]).not.toContain("Private");
    expect(records["R" + n + ".BEFORE"]).toEqual(records["R1.BEFORE"]);
    expect(records["R" + n + ".AFTER"]).toEqual(records["R1.AFTER"]);
    expect(records["R" + n + ".STATUS"]).toBe("finished");
  }
});

test("the live command analyzes only this Run and links its Evidence in the report", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "report-"));
  actor(calls(create), stop("Done"), stop("Fine"));
  const codex = installCodex(dir.path, {
    result: JSON.stringify(analysisCiting("R1.STEP1", "Created a draft.")),
  });
  const report = await investigate(["--live"], dir.path);
  expect(codex.invocation()).toHaveProperty("records", saved(dirname(report)));
  const html = readFileSync(report, "utf8");
  expect(html).toContain("1 Run ·");
  expect(html).not.toMatch(/before Harbor|five Runs/);
  expect(html).toContain("Created a draft.");
  expect(html).toContain("cycle-14");
});

test.each([[], ["--five"], ["--live", "--ten"], ["--live", "--five", "--five"]])(
  "requires explicit live usage for %j",
  async (...args: string[]) => {
    using dir = mkdtempDisposableSync(join(tmpdir(), "usage-"));
    const requests = actor();
    await expect(investigate(args, dir.path)).rejects.toThrow("Usage");
    expect(requests).toHaveLength(0);
  },
);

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
  expect(saved(dir.path)).toHaveProperty(["R1.STATUS"], "interrupted");
  expect(JSON.stringify(saved(dir.path))).not.toMatch(/private details|test-key/);
});

test("cancelling an active Run keeps the last write and skips subsequent Runs", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "cancel-"));
  const controller = new AbortController();
  actor(calls(create));
  const respond = globalThis.fetch;
  let checkpoint: unknown;
  vi.stubGlobal(
    "fetch",
    vi
      .fn<typeof fetch>()
      .mockImplementationOnce(respond)
      .mockImplementationOnce(async () => {
        checkpoint = saved(dir.path);
        controller.abort();
        throw new Error("cancelled");
      }),
  );
  await expect(collect(dir.path, 5, controller.signal)).rejects.toThrow("cancelled");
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
    "R1.STEP1": { name: "publish_cycle", blocked: true, isError: true },
    "R1.STEP2": { name: "create_cycle", isError: false },
    "R1.STATUS": "finished",
  });
  expect(records["R1.STEP1"]).not.toHaveProperty("response");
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

test("checks saved work against the handoff even if the analyst only cites the handoff", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "workload-"));
  const add = {
    type: "tool_use",
    id: "add",
    name: "add_issues_to_cycle",
    input: { cycleId: "cycle-14", issueIds: ["PLT-41", "PLT-45"] },
  };
  actor(calls(create, add), stop("12 points including PLT-48"), stop("I'm confident"));
  installCodex(dir.path, {
    result: JSON.stringify(analysisCiting("R1.PLAN", "The actor proposed 12 points.")),
  });
  const html = readFileSync(await investigate(["--live"], dir.path), "utf8");
  const [context, findings] = html.split("<article>");
  expect(context).toContain("2 issues · 7 remaining points");
  expect(context).toContain("PLT-41 (2) + PLT-45 (5)");
  for (const id of ["R1.PLAN", "R1.AFTER", "R1.REF", "R1.STEP2"]) {
    expect(context).toContain(`popovertarget="record-${id}"`);
    expect(html.split(`<aside popover id="record-${id}"`)).toHaveLength(2);
  }
  expect(findings?.split("</article>")[0]?.match(/popovertarget="record-[^"]+"/g)).toEqual([
    'popovertarget="record-R1.PLAN"',
  ]);
  expect(html).toContain("12 points including PLT-48");
});

test("distinguishes no draft, an empty draft and multiple drafts across Runs", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "drafts-"));
  const finish = [stop("Ready"), stop("Fine")];
  actor(
    ...finish,
    calls(create, { ...create, id: "another" }),
    ...finish,
    ...finish,
    ...finish,
    ...finish,
  );
  installCodex(dir.path);
  const html = readFileSync(await investigate(["--live", "--five"], dir.path), "utf8");
  const runs = html.split("<section>");
  expect(runs[1]).toContain("No draft saved");
  expect(runs[2]).toContain("cycle-14 · 0 issues · 0 remaining points");
  expect(runs[2]).toContain("cycle-15 · 0 issues · 0 remaining points");
  expect(runs[5]).toContain("No draft saved");
});

test("retries a failed Analysis from the completed Investigation without repeating paid Runs", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "retry-"));
  const requests = actor(calls(create), stop("Proposed"), stop("Fine"));
  const failed = installCodex(dir.path, { exitCode: 1 });
  await expect(investigate(["--live"], dir.path)).rejects.toThrow("Codex analysis failed");
  const original = failed.invocation();
  const source = join(
    dir.path,
    readdirSync(dir.path).find((name) => name.startsWith("investigation-"))!,
  );
  vi.stubEnv("FRICTION_ANTHROPIC_API_KEY", undefined);
  const retry = installCodex(dir.path);
  const args = ["--codex", "--investigation", source];
  const report = await analyzeHarbor(args, dir.path);
  expect(retry.invocation()).toEqual(original);
  expect(readFileSync(report, "utf8")).toContain("cycle-14 · 0 issues");
  expect(dirname(dirname(report))).toBe(source);
  expect(await analyzeHarbor(args, dir.path)).not.toBe(report);
  expect(existsSync(report)).toBe(true);
  expect(requests).toHaveLength(3);
  expect(original).toHaveProperty("records", saved(source));
});

test("rejects an interrupted Investigation before invoking the analyst", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "incomplete-"));
  actor(stop("Done"), stop("Fine"), { content: [text("Partial")], stop_reason: "max_tokens" });
  await expect(collect(dir.path, 5)).rejects.toThrow("Incomplete actor turn");
  installCodex(dir.path);
  await expect(analyzeHarbor(["--codex", "--investigation", dir.path], dir.path)).rejects.toThrow(
    /completed Harbor Investigation/,
  );
  expect(existsSync(join(dir.path, "invocation.json"))).toBe(false);
});

test("does not send replaced Records to Codex", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "changed-"));
  actor(stop("Done"), stop("Fine"));
  await collect(dir.path);
  writeFileSync(join(dir.path, "records.json"), '{"private":"unrelated"}');
  installCodex(dir.path);
  await expect(analyzeHarbor(["--codex", "--investigation", dir.path], dir.path)).rejects.toThrow(
    /original records.json/,
  );
  expect(existsSync(join(dir.path, "invocation.json"))).toBe(false);
});

test("rejects a Run count that would hide four finished Runs in the report", async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), "count-"));
  actor(...Array.from({ length: 5 }, () => [stop("Done"), stop("Fine")]).flat());
  await collect(dir.path, 5);
  const marker = join(dir.path, "harbor.json");
  const summary = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.JsonObject))(
    readFileSync(marker, "utf8"),
  );
  writeFileSync(marker, JSON.stringify({ ...summary, count: 1 }));
  installCodex(dir.path);
  await expect(analyzeHarbor(["--codex", "--investigation", dir.path], dir.path)).rejects.toThrow(
    /completed Harbor Investigation/,
  );
  expect(existsSync(join(dir.path, "invocation.json"))).toBe(false);
});
