import { once } from "node:events";
import { chmodSync, writeFileSync } from "node:fs";
import { IncomingMessage, request as httpRequest } from "node:http";
import { dirname, join } from "node:path";
import { Effect } from "effect";
import { assert, beforeAll, expect, test } from "vite-plus/test";
import { executeCli } from "../entrypoints/cli.ts";
import { developerAuthorization } from "../runtime/local/credentials.ts";
import { sandbox, startInProcess } from "../testing/sandbox.ts";

async function openApi() {
  await using setup = new AsyncDisposableStack();
  const local = setup.use(sandbox());
  const { port } = setup.use(await startInProcess(local.database));
  const opened = setup.move();
  return {
    url: `http://127.0.0.1:${port}/api/workspaces`,
    authorization: developerAuthorization(local.database, port, false),
    credentialFile: join(dirname(local.database), "developer.token"),
    listWorkspaces: () =>
      Effect.runPromise(executeCli(local.database, ["workspace", "list"], local.root, port)),
    [Symbol.asyncDispose]: () => opened.disposeAsync(),
  };
}

let api: Awaited<ReturnType<typeof openApi>>;

beforeAll(async () => {
  api = await openApi();

  return () => api[Symbol.asyncDispose]();
}, 30_000);

const create = '{"action":"create","name":"Secret"}';

async function send(headers: Record<string, string>, body = create) {
  const response = await fetch(api.url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body,
  });
  await response.body?.cancel();
  return response.status;
}

test("a request for another host is refused", async () => {
  const request = httpRequest(api.url, {
    method: "POST",
    headers: { host: "other.example", authorization: api.authorization },
  });
  request.end();
  const response: unknown = (await once(request, "response"))[0];
  assert(response instanceof IncomingMessage);
  response.resume();

  expect(response.statusCode).toBe(403);
});

test.for([
  { credential: "no credential", headers: {} },
  { credential: "a wrong credential", headers: { authorization: "Bearer " + "0".repeat(64) } },
])("a request with $credential can't create a Workspace", async ({ headers }) => {
  expect(await send(headers)).toBe(401);
  expect(await api.listWorkspaces()).toContain("No Workspaces");
});

test.for([
  { problem: "from a web page", headers: { origin: "https://example.org" }, status: 403 },
  { problem: "that isn't JSON", headers: { "content-type": "text/plain" }, status: 415 },
  { problem: "with malformed JSON", body: "{", status: 400 },
  { problem: "with an unknown field", body: '{"action":"list","other":1}', status: 400 },
  {
    problem: "that's too large",
    body: JSON.stringify({ action: "create", name: " ".repeat(20_000) + "Large" }),
    status: 400,
  },
])("a request $problem is refused, even with the credential", async (example) => {
  const { headers, body, status } = example;

  expect(await send({ authorization: api.authorization, ...headers }, body)).toBe(status);
  expect(await api.listWorkspaces()).toContain("No Workspaces");
});

test("the CLI explains that the server rejected its credential", async () => {
  await using other = await openApi();
  writeFileSync(other.credentialFile, "installed:" + "f".repeat(64));

  await expect(other.listWorkspaces()).rejects.toContain("rejected");
}, 20_000);

test("the CLI refuses a credential that other users can read", async () => {
  await using other = await openApi();
  chmodSync(other.credentialFile, 0o644);

  await expect(other.listWorkspaces()).rejects.toContain("private data directory");
}, 20_000);
