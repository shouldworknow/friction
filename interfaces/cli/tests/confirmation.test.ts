import { once } from "node:events";
import { createServer } from "node:http";
import { Effect, Result } from "effect";
import { expect, test } from "vite-plus/test";
import { execute, type CliSettings } from "../index.ts";

const workspace = "The developer's team";
const sessionId = "019ae9bb-c725-73fc-9d79-eab51264b182";
const id = "src_" + sessionId;
const servers = ["x".repeat(4096)];
const preview = {
  workspace,
  sessionId,
  servers,
  clients: ["reviewer"],
  completedTurns: 1,
  omittedTurns: [],
  pendingTurns: [],
  outcome: "created",
  sourceId: null,
  disclosureRefs: [],
  added: 2,
  previewId: sessionId,
};
const details = {
  workspace,
  source: {
    id,
    externalId: sessionId,
    type: "codex",
    startedAt: null,
    endedAt: null,
    servers,
    recordCount: 2,
  },
};

async function run(command: string[], replies: object[], ...answers: string[]) {
  const requests: unknown[] = [];
  await using server = createServer((request, response) => {
    let body = "";
    request.setEncoding("utf8").on("data", (chunk: string) => {
      body += chunk;
    });
    request.on("end", () => {
      requests.push(JSON.parse(body));
      const reply = replies.shift();
      if (reply) response.end(JSON.stringify(reply));
      else response.destroy();
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error();
  const settings: CliSettings = {
    port: address.port,
    dev: true,
    dataRoot: "/demo",
    cliPath: "/app/cli.ts",
    devPath: "/app/dev.ts",
    skillBundle: "/app/skill",
    authorization: () => "synthetic",
    start: () => Effect.die("unexpected server startup"),
  };
  const prompts: string[] = [];
  const result = await Effect.runPromise(
    execute(settings, "/project", [...command, "--workspace", workspace], (question) => {
      prompts.push(question);
      return Effect.succeed(answers.shift() ?? "");
    }).pipe(Effect.result),
  );
  return { prompts, requests, result };
}

async function interrupted(command: string[], summary: object, answer: string) {
  const { prompts, result } = await run(command, [summary], answer);
  const [prompt] = prompts;
  if (!prompt) throw new Error("Expected a confirmation prompt");
  return { prompt, result: Result.getOrThrow(Result.flip(result)) };
}

test("a lost save reply directs the developer back to the reviewed Workspace", async () => {
  const { prompt, result } = await interrupted(["import", "codex", sessionId], preview, "save");
  expect(prompt.slice(-500)).toContain("reviewer");
  expect(prompt.slice(-500)).toContain(workspace);
  expect(result).toMatch(/may have.*--dev sources list --workspace=.*team/s);
});

test("removal keeps the target visible and explains how to check a lost reply", async () => {
  const { prompt, result } = await interrupted(["sources", "remove", id], details, "remove");
  expect(prompt.slice(-500)).toContain(workspace);
  expect(prompt.slice(-500)).toContain(id);
  expect(result).toMatch(/may have.*--dev sources list --workspace=.*team/s);
});

test("a disclosure warning guides inspection before considering replacement", async () => {
  const ref = id + ".R37";
  const { prompt } = await interrupted(
    ["import", "codex", sessionId],
    {
      ...preview,
      outcome: "appended",
      sourceId: id,
      disclosureRefs: [ref],
    },
    "save",
  );
  expect(prompt).toContain("Inspect");
  expect(prompt).toContain(
    "--dev sources show '" + ref + "' --workspace='The developer'\\''s team'",
  );
  expect(prompt).toMatch(/reimport.*same/i);
  expect(prompt).not.toContain("Consider removing");
});

test("show requests only the cited Record in the selected Workspace", async () => {
  const ref = id + ".R2";
  const record = { kind: "agent", phase: "final", text: "Second", turn: 1, line: 3 };
  const page = [{ record, ref, importerVersion: "2", redactionVersion: "15" }];
  const { requests, result } = await run(["sources", "show", ref], [details, page]);
  expect(requests[1]).toEqual({
    action: "show",
    selection: { name: workspace },
    id,
    position: 2,
    through: 2,
  });
  expect(Result.getOrThrow(result)).toContain(ref);
  const missing = await run(["sources", "show", id + ".R3"], [details]);
  expect(Result.getOrThrow(Result.flip(missing.result))).toContain("2 Records");
});

test("the save prompt reports visible additions even in the middle of a long Record", async () => {
  const summary = { ...preview, outcome: "appended", sourceId: id, added: 10 };
  const messages = ["x".repeat(9000), ...Array.from({ length: 9 }, () => "Later")];
  const records = messages.map((text, index) => ({
    kind: "request",
    turn: index + 1,
    line: index + 1,
    text,
  }));
  const { prompts, result } = await run(
    ["import", "codex", sessionId],
    [
      summary,
      { position: 37, records },
      { active: true },
      { active: true },
      { sourceId: id, added: 10 },
    ],
    "r",
    "n",
    "n",
    "save",
  );
  expect(prompts[1]).toContain("Addition 1 of 10");
  expect(prompts[2]).not.toContain("Later");
  expect(prompts[2]).toContain("R37 continued");
  expect(prompts[2]).toContain("9 more Records");
  expect(prompts[3]).toContain("Later");
  expect(prompts[3]).toContain("R46");
  expect(prompts[3]).not.toContain("more Records");
  for (const prompt of prompts.slice(1)) {
    const footer = prompt.slice(-300);
    expect(footer).toContain(id);
    expect(footer).toContain(workspace);
    expect(footer).toContain("reviewer");
    expect(footer).toContain("save to add all 10 Records");
  }
  expect(Result.getOrThrow(result)).toContain("Saved 10");
});
