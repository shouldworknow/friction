import { mkdtempDisposableSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, expect, test } from "vite-plus/test";
import { openProbe } from "../testing/access.ts";
import { connect, runtime } from "../testing/mcp.ts";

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

test("the Source tools don't offer a choice of Workspace", async () => {
  const { tools } = await sources.client.listTools();

  for (const { inputSchema } of tools)
    expect(inputSchema.properties).not.toHaveProperty("workspaceId");
});

test.for(["list_sources", "read_records"])(
  "without a grant, %s explains how to get access, but not where Friction keeps its files",
  async (name) => {
    const result = await sources.client.callTool({ name, arguments: {} });

    expect(result).toMatchObject(refused);
    expect(result.structuredContent).toBeUndefined();
    const guidance = JSON.stringify(result.content);
    for (const step of [
      "friction_cli",
      "app/entrypoints/cli.ts",
      "workspace current",
      "access status codex",
      "--client",
    ])
      expect(guidance).toContain(step);
    expect(guidance).not.toContain("--dev");
    expect(guidance).not.toContain(join(import.meta.dirname, "../.."));
    expect(guidance).not.toContain(sources.directory);
  },
);

test("a client gets a credential only once it's granted access", async () => {
  const workspace = await server.createWorkspace();
  expect(await workspace.headers()).toEqual({});

  expect(await workspace.grant()).toContain("future imports");

  expect((await workspace.headers())["Authorization"]).toMatch(/^Bearer /);
});

test("granting access twice keeps the same credential", async () => {
  const workspace = await server.createGrantedWorkspace();

  expect(await workspace.grant()).toContain("already");

  expect(await workspace.headers()).toEqual(workspace.credentials);
});

test("a grant reads the Workspace it was made for", async () => {
  const workspace = await server.createGrantedWorkspace();
  await using session = await server.openSession(workspace.credentials);

  expect((await session.read()).structuredContent).toEqual({ id: workspace.id });
});

test("only a successful read counts as use", async () => {
  const workspace = await server.createGrantedWorkspace();
  await using session = await server.openSession(workspace.credentials);
  expect(await workspace.status()).toContain("Never");

  expect(await session.read({ fail: true })).toMatchObject(refused);
  expect(await workspace.status()).toContain("Never");

  await session.read();
  expect(await workspace.status()).toMatch(/Last successful tool call \d{4}-/);
});

test("revoking access stops reads in an open session", async () => {
  const workspace = await server.createGrantedWorkspace();
  await using session = await server.openSession(workspace.credentials);
  await session.read();

  expect(await workspace.revoke()).toContain("Revoked");

  expect(await session.read()).toMatchObject(refused);
});

test("revoking access twice reports that there's no grant", async () => {
  const workspace = await server.createGrantedWorkspace();
  await workspace.revoke();

  expect(await workspace.revoke()).toContain("No grant");
});

test("granting access again doesn't revive the old credential or its last use", async () => {
  const workspace = await server.createGrantedWorkspace();
  await using session = await server.openSession(workspace.credentials);
  await session.read();
  await workspace.revoke();

  await workspace.grant();

  expect(await session.read()).toMatchObject(refused);
  expect(await workspace.status()).toContain("Never");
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

test("a web page can't use a client's credential", async () => {
  const { credentials } = await server.createGrantedWorkspace();

  const response = await fetch(server.url, {
    method: "POST",
    headers: { ...credentials, origin: "https://example.com" },
  });

  expect(response.status).toBe(403);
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

test("only the current user can read a saved credential", async () => {
  const workspace = await server.createGrantedWorkspace();

  expect(statSync(await workspace.credentialFile()).mode & 0o777).toBe(0o600);
});

test("a corrupt credential is reported and stops working, even in an open session", async () => {
  const workspace = await server.createGrantedWorkspace();
  await using session = await server.openSession(workspace.credentials);
  await session.read();

  writeFileSync(await workspace.credentialFile(), "a".repeat(64));

  expect(await workspace.status()).toContain("Credential invalid");
  expect(await workspace.headers()).toEqual({});
  expect(await session.read()).toMatchObject(refused);
});

test("a lost credential is replaced only after revoking the grant", async () => {
  const workspace = await server.createGrantedWorkspace();
  rmSync(await workspace.credentialFile());

  expect(await workspace.grant()).toContain("Credential missing");
  expect(await workspace.headers()).toEqual({});

  await workspace.revoke();
  await workspace.grant();
  expect((await workspace.headers())["Authorization"]).toMatch(/^Bearer /);
});
