import { once } from "node:events";
import { IncomingMessage, request as httpRequest } from "node:http";
import { Effect } from "effect";
import { assert, beforeAll, expect, test } from "vite-plus/test";
import { executeCli } from "../../entrypoints/cli.ts";
import { developerHeader } from "../../testing/developer.ts";
import { sandbox, startInProcess } from "../../testing/sandbox.ts";

async function openApi() {
  await using setup = new AsyncDisposableStack();
  const local = setup.use(sandbox());
  const { port } = setup.use(await startInProcess(local.dataRoot));
  const opened = setup.move();
  return {
    url: `http://127.0.0.1:${port}/api/workspaces`,
    sourcesUrl: `http://127.0.0.1:${port}/api/sources`,
    authorization: developerHeader(local.dataRoot, port, false),
    listWorkspaces: () =>
      Effect.runPromise(executeCli(local.dataRoot, ["workspace", "list"], local.root, port)),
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
  { credential: "a wrong credential", headers: { authorization: `Bearer ${"0".repeat(64)}` } },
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
    body: JSON.stringify({ action: "create", name: `${" ".repeat(20_000)}Large` }),
    status: 400,
  },
])("a request $problem is refused, even with the credential", async (example) => {
  const { headers, body, status } = example;

  expect(await send({ authorization: api.authorization, ...headers }, body)).toBe(status);
  expect(await api.listWorkspaces()).toContain("No Workspaces");
});

test("a request with an unknown field inside another is refused before anything is looked up", async () => {
  const selection = { type: "name", name: "Unknown", other: 1 };

  const response = await fetch(api.sourcesUrl, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: api.authorization },
    body: JSON.stringify({ action: "list", selection }),
  });

  expect(response.status).toBe(400);
  expect(await response.text()).toContain("Could not read the request");
});
