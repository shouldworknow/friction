import { beforeAll, expect, test } from "vite-plus/test";
import { openProbe } from "../../testing/access.ts";

let server: Awaited<ReturnType<typeof openProbe>>;

beforeAll(async () => {
  server = await openProbe();

  return () => server[Symbol.asyncDispose]();
}, 30_000);

const refused = { isError: true };

async function request(
  method: "tools/list" | "tools/call",
  headers: Record<string, string> = {},
): Promise<unknown> {
  const version = "2026-07-28";
  const call = method === "tools/call";
  const response = await fetch(server.url, {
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
  return response.json();
}

function expectGuidanceOnly(response: unknown) {
  expect(response).not.toHaveProperty("result.structuredContent");
  expect(JSON.stringify(response)).toContain("access status");
}

test("without a session or a grant, a client can list the tools", async () => {
  expect(await request("tools/list")).toMatchObject({ result: { tools: [{ name: "probe" }] } });
});

test("without a session or a grant, a client can't read", async () => {
  const response = await request("tools/call");

  expect(response).toMatchObject({ result: refused });
  expectGuidanceOnly(response);
});

test("without a session, a client reads until its grant is revoked", async () => {
  const workspace = await server.createGrantedWorkspace();
  const read = () => request("tools/call", workspace.credentials);
  expect(await read()).toMatchObject({ result: { structuredContent: { id: workspace.id } } });

  await workspace.revoke();

  const response = await read();
  expect(response).toMatchObject({ result: refused });
  expectGuidanceOnly(response);
  expect(JSON.stringify(response)).not.toContain(workspace.id);
});

async function openSession(access: "anonymous" | "granted") {
  const workspace = await server.createGrantedWorkspace();
  const headers = access === "granted" ? workspace.credentials : {};
  const session = await server.openSession(headers);
  const expected = access === "granted" ? { structuredContent: { id: workspace.id } } : refused;
  return { ...session, headers, expected };
}

const callWith = (headers: Record<string, string>, sessionId: string) =>
  fetch(server.url, {
    method: "POST",
    headers: {
      ...headers,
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

const endWith = (headers: Record<string, string>, sessionId: string) =>
  fetch(server.url, { method: "DELETE", headers: { ...headers, "Mcp-Session-Id": sessionId } });

test.for(["anonymous", "granted"] as const)(
  "a session opened with %s access can't be used or ended with another Workspace's credential",
  async (access) => {
    await using session = await openSession(access);
    const other = await server.createGrantedWorkspace();

    expect((await callWith(other.credentials, session.id)).status).toBe(403);
    expect((await endWith(other.credentials, session.id)).status).toBe(403);

    expect(await other.status()).toContain("Never");
    expect(await session.read()).toMatchObject(session.expected);
  },
);

test.for(["anonymous", "granted"] as const)(
  "a session opened with %s access can be ended once by the client that opened it",
  async (access) => {
    await using session = await openSession(access);

    expect((await endWith(session.headers, session.id)).status).toBe(204);
    expect((await endWith(session.headers, session.id)).status).toBe(404);
  },
);
