import { once } from "node:events";
import { createServer } from "node:http";
import { Effect } from "effect";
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

async function interrupted(command: string[], summary: object, answer: string) {
  let requests = 0;
  await using server = createServer((request, response) => {
    request.resume();
    if (++requests === 1) response.end(JSON.stringify(summary));
    else response.destroy();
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
    authorization: () => "synthetic",
    start: () => Effect.die("unexpected server startup"),
  };
  let prompt = "";
  const result = await Effect.runPromise(
    Effect.flip(
      execute(settings, "/project", [...command, "--workspace", workspace], (question) => {
        prompt = question;
        return Effect.succeed(answer);
      }),
    ),
  );
  return { prompt: prompt.slice(-500), result };
}

test("a lost save reply directs the developer back to the reviewed Workspace", async () => {
  const { prompt, result } = await interrupted(["import", "codex", sessionId], preview, "save");
  expect(prompt).toContain("reviewer");
  expect(prompt).toContain(workspace);
  expect(result).toMatch(/may have.*--dev sources list --workspace=.*team/s);
});

test("removal keeps the target visible and explains how to check a lost reply", async () => {
  const { prompt, result } = await interrupted(["sources", "remove", id], details, "remove");
  expect(prompt).toContain(workspace);
  expect(prompt).toContain(id);
  expect(result).toMatch(/may have.*--dev sources list --workspace=.*team/s);
});
