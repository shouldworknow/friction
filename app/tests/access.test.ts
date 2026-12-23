import { mkdtempDisposableSync, writeFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Layer, Schema } from "effect";
import { expect, test } from "vite-plus/test";
import { connect, runtime } from "../testing/mcp.ts";
import { developerAuthorization } from "../runtime/local/credentials.ts";

test("the production endpoint supports discovery without exposing test tools", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-discover-"));
  await using server = await runtime(data.path, false, Layer.empty);
  await using session = await connect(server.url);
  expect((await session.client.listTools()).tools).toEqual([]);
}, 20_000);

test("ungranted clients discover a tool but receive only recovery guidance", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-discover-"));
  await using server = await runtime(data.path);
  await using session = await connect(server.url);
  const { tools } = await session.client.listTools();
  expect(tools.map((t) => t.name).toSorted()).toEqual(["probe"]);
  for (const tool of tools) {
    expect(tool.annotations).toMatchObject({
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    });
    expect(tool.inputSchema.properties).not.toHaveProperty("workspaceId");
    const result = await session.client.callTool({ name: tool.name, arguments: {} });
    expect(result.isError).toBe(true);
    const guidance = JSON.stringify(result.content);
    expect(guidance).toContain("friction_cli");
    expect(guidance).toContain("app/entrypoints/cli.ts");
    expect(guidance).toContain("workspace current");
    expect(guidance).toContain("access status codex");
    expect(guidance).toContain("--client");
    expect(guidance).not.toContain("--dev");
    expect(guidance).not.toContain(join(import.meta.dirname, "../.."));
    expect(guidance).not.toContain(data.path);
    expect(result.structuredContent).toBeUndefined();
  }
}, 20_000);

test("grant, read, revoke and regrant preserve discovery but never restore old access", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-grant-"));
  await using server = await runtime(data.path);
  const workspace = await server.run("workspace", "create", "Harbor");
  await server.run("workspace", "link", "Harbor");
  expect(await server.headers()).toEqual({});
  expect(await server.run("access", "grant", "codex")).toContain("future imports");
  const credentials = await server.headers();
  expect(credentials["Authorization"]).toMatch(/^Bearer /);
  expect(await server.run("access", "grant", "codex")).toContain("already");
  expect(await server.headers()).toEqual(credentials);
  await using session = await connect(server.url, credentials);
  await session.client.listTools();
  const status = () => server.run("access", "status", "codex");
  expect(await status()).toContain("Never");
  expect(
    (await session.client.callTool({ name: "probe", arguments: { fail: true } })).isError,
  ).toBe(true);
  expect(await status()).toContain("Never");
  const read = () => session.client.callTool({ name: "probe", arguments: {} });
  expect((await read()).structuredContent).toEqual({ id: workspace.split("\t")[1] });
  expect(await status()).toMatch(/Last successful tool call \d{4}-/);
  expect(await server.run("access", "revoke", "codex")).toContain("Revoked");
  expect((await read()).isError).toBe(true);
  expect(await server.run("access", "revoke", "codex")).toContain("No grant");
  await server.run("access", "grant", "codex");
  expect((await read()).isError).toBe(true);
  expect(await status()).toContain("Never");
}, 20_000);

async function sessionlessRequest(
  url: URL,
  method: "tools/list" | "tools/call",
  headers: Record<string, string> = {},
) {
  const version = "2026-07-28";
  const call = method === "tools/call";
  const response = await fetch(url, {
    method: "POST",
    headers: {
      ...headers,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "Mcp-Protocol-Version": version,
      "Mcp-Method": method,
      ...(call ? { "Mcp-Name": "probe" } : {}),
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method,
      params: {
        _meta: {
          "io.modelcontextprotocol/protocolVersion": version,
          "io.modelcontextprotocol/clientCapabilities": {},
        },
        ...(call ? { name: "probe", arguments: {} } : {}),
      },
    }),
  });
  expect(response.status).toBe(200);
  expect(response.headers.has("mcp-session-id")).toBe(false);
  const body: unknown = await response.json();
  return body;
}

test("sessionless MCP allows discovery and checks the grant on every read", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-sessionless-"));
  await using server = await runtime(data.path);
  const workspace = await server.run("init");
  const id = Schema.decodeUnknownSync(Schema.NonEmptyString)(workspace.split("\t")[1]);
  await server.run("access", "grant", "codex");
  const headers = await server.headers();
  const read = () => sessionlessRequest(server.url, "tools/call", headers);
  function expectDenied(response: unknown) {
    expect(response).toMatchObject({ result: { isError: true } });
    expect(response).not.toHaveProperty("result.structuredContent");
    expect(JSON.stringify(response)).toContain("access status");
    expect(JSON.stringify(response)).not.toContain(id);
  }

  expect(await sessionlessRequest(server.url, "tools/list")).toMatchObject({
    result: { tools: [{ name: "probe" }] },
  });
  expectDenied(await sessionlessRequest(server.url, "tools/call"));
  expect(await read()).toMatchObject({
    result: { structuredContent: { id } },
  });

  await server.run("access", "revoke", "codex");
  expectDenied(await read());
}, 20_000);

test.each(["anonymous", "granted"] as const)(
  "refreshing headers cannot transfer a session opened with %s access",
  async (initial) => {
    using data = mkdtempDisposableSync(join(tmpdir(), "friction-relink-"));
    await using server = await runtime(data.path);
    const initialWorkspace = await server.run("init");
    await server.run("access", "grant", "codex");
    const a = { anonymous: {}, granted: await server.headers() }[initial];
    await using first = await connect(server.url, a);
    await first.client.listTools();
    const other = await server.run("workspace", "create", "Other");
    await server.run("workspace", "link", "Other");
    await server.run("access", "grant", "codex");
    const b = await server.headers();
    const sessionId = Schema.decodeUnknownSync(Schema.NonEmptyString)(first.transport.sessionId);
    expect(sessionId).toBeTruthy();
    const response = await fetch(server.url, {
      method: "POST",
      headers: {
        ...b,
        "Mcp-Session-Id": sessionId,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 12,
        method: "tools/call",
        params: { name: "probe", arguments: {} },
      }),
    });
    expect(response.status).toBe(403);
    const terminate = async (headers: Record<string, string>) =>
      (
        await fetch(server.url, {
          method: "DELETE",
          headers: { ...headers, "mcp-session-id": sessionId },
        })
      ).status;
    expect(await terminate(b)).toBe(403);
    expect(await server.run("access", "list")).toContain("Never");
    expect(await server.run("access", "status", "codex")).toContain("Never");
    await using second = await connect(server.url, b);
    expect(
      (await second.client.callTool({ name: "probe", arguments: {} })).structuredContent,
    ).toMatchObject({ id: other.split("\t")[1] });
    const original = await first.client.callTool({ name: "probe", arguments: {} });
    const expected = {
      anonymous: { isError: true },
      granted: { structuredContent: { id: initialWorkspace.split("\t")[1] } },
    };
    expect(original).toMatchObject(expected[initial]);
    expect(await terminate(a)).toBe(204);
    expect(await terminate(a)).toBe(404);
  },
  20_000,
);

test("developer and MCP credentials cannot be exchanged and browser requests are rejected", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-credentials-"));
  await using server = await runtime(data.path);
  await server.run("init");
  await server.run("access", "grant", "codex");
  const headers = await server.headers();
  const admin = await fetch(new URL("/api/access", server.url), {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: "{}",
  });
  expect(admin.status).toBe(401);
  const browser = await fetch(server.url, {
    method: "POST",
    headers: { ...headers, origin: "https://example.com" },
  });
  expect(browser.status).toBe(403);
  await using session = await connect(server.url, {
    Authorization: developerAuthorization(
      join(data.path, "postgres"),
      Number(server.url.port),
      false,
    ),
  });
  expect((await session.client.callTool({ name: "probe", arguments: {} })).isError).toBe(true);
  expect(await server.run("access", "status", "codex")).toContain("Never");
}, 20_000);

test("restart refreshes the bearer and lost or corrupt credentials require explicit replacement", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-refresh-"));
  let old: Record<string, string>;
  {
    await using server = await runtime(data.path);
    await server.run("init");
    await server.run("access", "grant", "codex");
    old = await server.headers();
  }
  await using server = await runtime(data.path);
  const current = await server.headers();
  expect(current).not.toEqual(old);
  await using stale = await connect(server.url, old);
  const call = { name: "probe", arguments: {} };
  expect((await stale.client.callTool(call)).isError).toBe(true);
  await using session = await connect(server.url, current);
  expect((await session.client.callTool(call)).structuredContent).toMatchObject({
    id: (await server.run("workspace", "current")).split("\t")[1],
  });
  const path = join(
    data.path,
    Schema.decodeUnknownSync(Schema.NonEmptyString)(
      readdirSync(data.path).find((file) => file.startsWith("grant-")),
    ),
  );
  expect(statSync(path).mode & 0o777).toBe(0o600);
  writeFileSync(path, "a".repeat(64));
  expect(await server.run("access", "status", "codex")).toContain("Credential invalid");
  expect(await server.headers()).toEqual({});
  expect((await session.client.callTool(call)).isError).toBe(true);
  rmSync(path);
  expect(await server.run("access", "grant", "codex")).toContain("Credential missing");
  expect(await server.headers()).toEqual({});
  await server.run("access", "revoke", "codex");
  await server.run("access", "grant", "codex");
  expect((await server.headers())["Authorization"]).toMatch(/^Bearer /);
}, 20_000);
