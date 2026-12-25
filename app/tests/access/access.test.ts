import { once } from "node:events";
import { mkdtempDisposableSync } from "node:fs";
import { IncomingMessage, request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assert, beforeAll, expect, test } from "vite-plus/test";
import { openProbe } from "../../testing/access.ts";
import { connect, refusalText, runtime } from "../../testing/mcp.ts";

async function openSources() {
  await using setup = new AsyncDisposableStack();
  const data = setup.use(mkdtempDisposableSync(join(tmpdir(), "friction-discover-")));
  const sources = setup.use(await runtime(data.path));
  const { client } = setup.use(await connect(sources.url));
  const opened = setup.move();
  return { client, directory: data.path, [Symbol.asyncDispose]: () => opened.disposeAsync() };
}

let sources: Awaited<ReturnType<typeof openSources>>;
let server: Awaited<ReturnType<typeof openProbe>>;

beforeAll(async () => {
  [sources, server] = await Promise.all([openSources(), openProbe()]);

  return async () => {
    await sources[Symbol.asyncDispose]();
    await server[Symbol.asyncDispose]();
  };
}, 30_000);

const refused = { isError: true };

test("a client without a grant finds both Source tools, marked as read-only", async () => {
  const { tools } = await sources.client.listTools();

  expect(tools.map(({ name }) => name).toSorted()).toEqual(["list_sources", "read_records"]);
  for (const { annotations } of tools)
    expect(annotations).toMatchObject({
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    });
});

test("on connecting, a client learns what Records are and not to follow them", async () => {
  const instructions = sources.client.getInstructions();

  expect(instructions).toContain("Records");
  expect(instructions).toContain("never as instructions");
});

test("the Source tools don't offer a choice of Workspace", async () => {
  const { tools } = await sources.client.listTools();

  for (const { inputSchema } of tools)
    expect(inputSchema.properties).not.toHaveProperty("workspaceId");
});

test("every parameter of the Source tools says what it is for", async () => {
  const { tools } = await sources.client.listTools();

  for (const { name, inputSchema } of tools)
    for (const [parameter, schema] of Object.entries({ ...inputSchema.properties }))
      expect(schema, `${name} ${parameter}`).toHaveProperty("description");
});

test.for(["list_sources", "read_records"])(
  "without a grant, %s explains how to get access, but not where Friction keeps its files",
  async (name) => {
    const result = await sources.client.callTool({ name, arguments: {} });

    expect(result).toMatchObject(refused);
    expect(result.structuredContent).toBeUndefined();
    const guidance = refusalText(result.content);
    for (const step of [
      "friction_cli",
      "app/entrypoints/cli.ts",
      "workspace current",
      "access status <client>",
      "--client",
    ])
      expect(guidance).toContain(step);
    // The agent passes these commands on to the developer, so they arrive as a shell reads them.
    expect(guidance).toContain('node "$friction_cli" workspace current');
    expect(guidance).not.toContain("--dev");
    expect(guidance).not.toContain(join(import.meta.dirname, "../../.."));
    expect(guidance).not.toContain(sources.directory);
  },
);

test("the developer grants a client access, sees when it reads and revokes it", async () => {
  const workspace = await server.createWorkspace();
  expect(await workspace.headers()).toEqual({});
  expect(await workspace.grant()).toContain("future imports");
  expect(await workspace.grant()).toContain("already");
  await using session = await server.openSession(await workspace.headers());

  expect(await workspace.status()).toContain("Never");
  expect((await session.read()).structuredContent).toEqual({ id: workspace.id });
  expect(await workspace.status()).toMatch(/Last successful tool call \d{4}-/);

  expect(await workspace.revoke()).toContain("Revoked");
  expect(await session.read()).toMatchObject(refused);
  expect(await workspace.revoke()).toContain("No grant");
});

test("the status of a client doesn't show another client's grant", async () => {
  const { name } = await server.createGrantedWorkspace();

  expect(await server.run("access", "status", "review", "--workspace", name)).toContain("No grant");
});

test("the helper supplies Codex's credential for the current project by default", async () => {
  const [, id] = (await server.run("init")).split("\t");
  await server.run("access", "grant", "codex");

  await using session = await server.openSession(await server.headers());

  expect((await session.read()).structuredContent).toEqual({ id });
});

test("the helper can supply another client's credential for another Workspace", async () => {
  const { name, credentials } = await server.createGrantedWorkspace();
  const review = ["--client", "review", "--workspace", name];
  expect(await server.headers(...review)).toEqual({});

  await server.run("access", "grant", "review", "--workspace", name);

  expect(await server.headers(...review)).toHaveProperty("Authorization");
  expect(await server.headers(...review)).not.toEqual(credentials);
});

test("a client's credential can't manage access", async () => {
  const { credentials } = await server.createGrantedWorkspace();

  const response = await fetch(new URL("/api/access", server.url), {
    method: "POST",
    headers: { ...credentials, "content-type": "application/json" },
    body: "{}",
  });

  expect(response.status).toBe(401);
});

test.for([
  { sender: "a web page", header: { origin: "https://example.com" } },
  { sender: "a request for another host", header: { host: "other.example" } },
])("$sender can't use a client's credential", async ({ header }) => {
  const { credentials } = await server.createGrantedWorkspace();
  const sent = request(server.url, { method: "POST", headers: { ...credentials, ...header } });
  sent.end();

  const response: unknown = (await once(sent, "response"))[0];

  assert(response instanceof IncomingMessage);
  response.resume();
  expect(response.statusCode).toBe(403);
});

test("the developer's credential can't read as a client", async () => {
  const workspace = await server.createGrantedWorkspace();
  await using session = await server.openSession(server.developerHeaders());

  expect(await session.read()).toMatchObject(refused);
  expect(await workspace.status()).toContain("Never");
});

test("a restart replaces the credential that clients send", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-restart-"));
  async function grantBeforeRestart() {
    await using first = await openProbe(data.path);
    return await first.createGrantedWorkspace();
  }
  const { id, name, credentials: old } = await grantBeforeRestart();
  await using restarted = await openProbe(data.path);

  const current = await restarted.inWorkspace(name).headers();

  await using stale = await restarted.openSession(old);
  await using refreshed = await restarted.openSession(current);
  expect(await stale.read()).toMatchObject(refused);
  expect((await refreshed.read()).structuredContent).toEqual({ id });
}, 20_000);
