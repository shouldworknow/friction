import { mkdtempDisposableSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { json } from "node:stream/consumers";
import { identifyProject } from "@friction/cli/testing";
import { Effect } from "effect";
import { expect, test } from "vite-plus/test";
import { executeCli } from "../entrypoints/cli.ts";
import {
  createDeveloperCredential,
  prepareDirectory,
  serverCredentials,
} from "../runtime/local/credentials.ts";
import { listen } from "../testing/listen.ts";

async function createCredentials(directory: string) {
  await Effect.runPromise(prepareDirectory(directory, false));
  const secret = await Effect.runPromise(createDeveloperCredential(directory, false));
  return serverCredentials(directory, secret);
}

async function openApi() {
  await using setup = new AsyncDisposableStack();
  const local = setup.use(mkdtempDisposableSync(join(tmpdir(), "friction-access-")));
  const directory = join(local.path, "postgres");
  const credentials = await createCredentials(directory);

  const requests: unknown[] = [];
  let reply: { status: number; body: unknown } = { status: 200, body: {} };
  async function answer(request: IncomingMessage, response: ServerResponse) {
    const authorized = credentials.verifyDeveloper(request.headers.authorization);
    if (!authorized || request.method !== "POST" || request.url !== "/api/access") {
      response.writeHead(401).end();
      return;
    }
    requests.push(await json(request));
    response.writeHead(reply.status).end(JSON.stringify(reply.body));
  }

  const server = setup.use(createServer((request, response) => void answer(request, response)));
  const port = await listen(server);
  setup.defer(credentials.publish(port));
  const opened = setup.move();

  return {
    requests,
    respond: (body: unknown, status = 200) => {
      reply = { status, body };
    },
    run: (...args: string[]) =>
      Effect.runPromise(executeCli(directory, args, import.meta.dirname, port)),
    [Symbol.asyncDispose]: () => opened.disposeAsync(),
  };
}

const workspace = { id: "ba9e8786-afab-4dfb-b903-2cc92ab5e0dc", name: "Team space" };
const grant = { client: "codex", grantedAt: "2026-01-01", lastUsedAt: null, credential: "ready" };

test("a grant covers future imports into the named Workspace", async () => {
  await using api = await openApi();
  api.respond({ workspace, grants: [grant], changed: true });

  const output = await api.run("--workspace=Team space", "access", "grant", "codex");

  expect(output).toMatch(/codex.*Team space.*future imports/);
  expect(api.requests).toEqual([
    { action: "grant", client: "codex", selection: { name: "Team space" } },
  ]);
});

test("repeating a grant says that the client already has access", async () => {
  await using api = await openApi();
  api.respond({ workspace, grants: [grant], changed: false });

  expect(await api.run("access", "grant", "codex")).toMatch(/already/i);
});

test.for(["missing", "invalid"])(
  "repeating a grant explains why reads fail when the credential is %s",
  async (credential) => {
    await using api = await openApi();
    api.respond({
      workspace,
      grants: [{ ...grant, client: "review", credential }],
      changed: false,
    });
    const output = await api.run("access", "grant", "review");
    expect(output.split("\n")[0]).toBe(
      `A grant exists for review in Workspace Team space, but its credential is ${credential}. Replace it to enable reads.`,
    );
    expect(output).toMatch(/access revoke review.*access grant review/s);
  },
);

test("a list shows each client and when it last read", async () => {
  await using api = await openApi();
  api.respond({ workspace, grants: [grant], changed: false });

  expect(await api.run("access", "list")).toMatch(/codex.*Never/);
});

test("the status of a missing credential shows its last use and how to replace it", async () => {
  await using api = await openApi();
  const missing = { ...grant, lastUsedAt: "2026-02-01", credential: "missing" };
  api.respond({ workspace, grants: [missing], changed: false });

  expect(await api.run("access", "status", "codex")).toMatch(
    /missing.*2026-02-01.*access revoke codex.*access grant codex/s,
  );
});

test("revoking access names the client and the Workspace", async () => {
  await using api = await openApi();
  api.respond({ workspace, grants: [], changed: true });

  const output = await api.run("--workspace=Team space", "access", "revoke", "codex");

  expect(output).toMatch(/revoked.*codex.*Team space/i);
  expect(api.requests).toEqual([
    { action: "revoke", client: "codex", selection: { name: "Team space" } },
  ]);
});

test("a Workspace without grants says so", async () => {
  await using api = await openApi();
  api.respond({ workspace, grants: [], changed: false });

  expect(await api.run("access", "status", "codex")).toContain("No grant");
  expect(await api.run("access", "list")).toContain("No grants");
});

test("an unknown Workspace points to the list of Workspaces", async () => {
  await using api = await openApi();
  api.respond({ error: { kind: "WorkspaceUnknown", name: "Team" } }, 400);

  await expect(api.run("access", "list", "--workspace", "Team")).rejects.toMatch(
    /Team.*workspace list/s,
  );
});

test("an unlinked project explains how to create or link a Workspace", async () => {
  await using api = await openApi();
  api.respond({ error: { kind: "ProjectUnlinked" } }, 400);

  await expect(api.run("access", "list")).rejects.toMatch(/cli\.ts' init.*workspace link/s);
  await expect(api.run("access", "status", "codex")).rejects.toContain("cli.ts' init");
});

test("an invalid response is reported", async () => {
  await using api = await openApi();
  api.respond({ workspace: { id: "broken", name: "Team" }, grants: [], changed: false });

  await expect(api.run("access", "list")).rejects.toContain("Invalid access response");
});

test("a rejected developer credential is reported", async () => {
  await using api = await openApi();
  api.respond({}, 401);

  await expect(api.run("access", "list")).rejects.toContain("rejected");
});

const bearer = `Bearer 9a7ce24f-6bbc-4a05-aa32-8c8de83aa277.${"a".repeat(64)}`;

test("the helper returns only the authorization header", async () => {
  await using api = await openApi();
  api.respond({ headers: { Authorization: bearer, unrelated: "private" } });

  expect(await api.run("mcp", "headers")).toBe(JSON.stringify({ Authorization: bearer }));
});

test("the helper asks for Codex in the current project by default", async () => {
  await using api = await openApi();
  api.respond({ headers: {} });

  await api.run("mcp", "headers");

  const { projectKey } = identifyProject(import.meta.dirname);
  expect(api.requests).toEqual([{ action: "headers", client: "codex", selection: { projectKey } }]);
});

test("the helper can ask for another client and Workspace", async () => {
  await using api = await openApi();
  api.respond({ headers: {} });

  await api.run("mcp", "headers", "--client", "review", "--workspace", "Shared");

  expect(api.requests).toEqual([
    { action: "headers", client: "review", selection: { name: "Shared" } },
  ]);
});

test("the helper returns empty JSON when the server is offline", async () => {
  using local = mkdtempDisposableSync(join(tmpdir(), "friction-offline-"));

  const output = await Effect.runPromise(
    executeCli(join(local.path, "postgres"), ["mcp", "headers"]),
  );

  expect(output).toBe("{}");
});

test.for([
  { reply: "no grant", body: { headers: {} }, status: 200 },
  {
    reply: "a malformed credential",
    body: { headers: { Authorization: `Bearer ${"b".repeat(64)}` } },
    status: 200,
  },
  { reply: "an unlinked project", body: { error: { kind: "ProjectUnlinked" } }, status: 400 },
  { reply: "a rejected developer credential", body: {}, status: 401 },
])("the helper returns empty JSON for $reply", async ({ body, status }) => {
  await using api = await openApi();
  api.respond(body, status);

  expect(await api.run("mcp", "headers")).toBe("{}");
});

test.for([
  "access grant",
  "access grant !bad",
  `access grant ${"a".repeat(64)}`,
  "access status codex --client other",
  "access revoke codex --workspace ",
  "access list --workspace=one --workspace=two",
  "access list codex",
  "mcp headers --client=a --client=b",
])("'%s' shows usage without connecting", async (command) => {
  await using api = await openApi();

  await expect(api.run(...command.split(" "))).rejects.toContain("Usage");

  expect(api.requests).toEqual([]);
});

test.for([
  { server: "installed", dev: false, command: "cli.ts' serve" },
  { server: "development", dev: true, command: "dev.ts'" },
])("without the $server server, a command says how to start it", async ({ dev, command }) => {
  using local = mkdtempDisposableSync(join(tmpdir(), "friction-offline-"));
  const list = executeCli(join(local.path, "postgres"), ["access", "list"], local.path, 4784, dev);

  await expect(Effect.runPromise(list)).rejects.toContain(command);
});
