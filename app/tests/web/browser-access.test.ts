import { execSync } from "node:child_process";
import { once } from "node:events";
import { createServer, IncomingMessage, request as httpRequest } from "node:http";
import { text } from "node:stream/consumers";
import { Effect } from "effect";
import { chromium } from "playwright";
import { afterEach, assert, beforeAll, expect, test, vi } from "vite-plus/test";
import { executeCli } from "../../entrypoints/cli.ts";
import { listen } from "../../testing/listen.ts";
import { fakeOpener } from "../../testing/opener.ts";
import { sandbox, startInProcess } from "../../testing/sandbox.ts";

async function openServer() {
  await using setup = new AsyncDisposableStack();
  const local = setup.use(sandbox());
  const server = setup.use(await startInProcess(local.dataRoot));
  const opened = setup.move();
  return { ...server, local, [Symbol.asyncDispose]: () => opened.disposeAsync() };
}

type Server = { port: number; run: (...args: string[]) => Promise<string> };

let server: Awaited<ReturnType<typeof openServer>>;

beforeAll(async () => {
  server = await openServer();

  return () => server[Symbol.asyncDispose]();
}, 30_000);

afterEach(() => vi.unstubAllEnvs());

type Options = { method?: string; headers?: Record<string, string>; port?: number };

/** Sends exactly these headers, which fetch would add to or refuse. */
async function visit(path: string, options: Options = {}) {
  const { method = "GET", headers = {}, port = server.port } = options;
  const request = httpRequest({ host: "127.0.0.1", port, path, method, headers });
  request.end();
  const response: unknown = (await once(request, "response"))[0];
  assert(response instanceof IncomingMessage);
  return {
    status: response.statusCode,
    headers: response.headers,
    setCookie: response.headers["set-cookie"]?.[0],
    body: await text(response),
  };
}

async function link({ run }: Server = server) {
  const url = /http:\S+/.exec(await run("open"))?.[0];
  assert(url);
  const { host, pathname, search } = new URL(url);
  return { url, path: `${pathname}${search}`, headers: { host } };
}

/** Follows a new link, and says which host and cookie it leads to. */
async function letIn(from: Server = server) {
  const { path, headers } = await link(from);
  const { setCookie = "" } = await visit(path, { port: from.port, headers });
  const [cookie] = setCookie.split(";");
  assert(cookie);
  return { host: headers.host, cookie, setCookie };
}

test("friction open lets the developer's browser in", async () => {
  const opened = fakeOpener(server.local.root);
  await using browser = await chromium.launch();
  const page = await browser.newPage();

  await Effect.runPromise(
    executeCli(server.local.dataRoot, ["open"], server.local.root, server.port),
  );
  await page.goto(`file://${await opened()}`);

  await page.getByRole("heading", { name: "Create a workspace" }).waitFor();
  expect(new URL(page.url()).port).toBe(String(server.port));
}, 20_000);

test("a server prints the command that opens it, whatever its port and data directory", async () => {
  using local = sandbox();
  fakeOpener(local.root);
  await using started = await local.serve();

  const printed = execSync(started.openCommand, { cwd: local.root, encoding: "utf8" });

  expect(printed).toContain(`.localhost:${started.port}/open?ticket=`);
}, 20_000);

test("another local server never gets the cookie, even from a site that sends the browser there", async () => {
  const cookies: (string | undefined)[] = [];
  await using other = createServer(({ headers }, response) => {
    cookies.push(headers.cookie);
    response.setHeader("content-type", "text/html");
    response.end("<h1>Taken</h1>");
  });
  const target = await listen(other);
  await using site = createServer((_, response) => {
    response.writeHead(302, { location: `http://127.0.0.1:${target}/` }).end();
  });
  const start = await listen(site);
  await using browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto((await link()).url);
  await page.getByRole("heading", { name: "Create a workspace" }).waitFor();

  await page.goto(`http://localhost:${start}/`);
  await page.getByRole("heading", { name: "Taken" }).waitFor();
  // The browser treats a page on another port as the same site, so this visit could bring cookies.
  await page.evaluate(() => location.assign("/again"));
  await page.waitForURL("**/again");

  expect(cookies).toEqual([undefined, undefined]);
}, 20_000);

test("a link works once", async () => {
  const { path, headers } = await link();
  await visit(path, { headers });

  const again = await visit(path, { headers });

  expect(again.status).toBe(403);
  expect(again.setCookie).toBe(undefined);
  expect(again.body).toContain("friction open");
});

test("an unused link stops working after five minutes", async () => {
  const { path, headers } = await link();
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 5 * 60_000 + 1 });
  try {
    const late = await visit(path, { headers });

    expect(late.status).toBe(403);
    expect(late.setCookie).toBe(undefined);
  } finally {
    vi.useRealTimers();
  }
});

test("a link works only under the name of the pages", async () => {
  const { path, headers } = await link();

  const refused = await visit(path);

  expect(refused.status).toBe(404);
  expect((await visit(path, { headers })).status).toBe(200);
});

test("a browser keeps its cookie for a month, out of reach of scripts and other hosts", async () => {
  const { setCookie } = await letIn();

  expect(setCookie.split("; ").slice(1).toSorted()).toEqual([
    "HttpOnly",
    "Max-Age=2592000",
    "Path=/",
    "SameSite=Strict",
  ]);
});

test("a browser is let in until Friction restarts, which also changes the address", async () => {
  using local = sandbox();
  const start = () => startInProcess(local.dataRoot);
  async function letInBeforeRestart() {
    await using first = await start();
    const { host, cookie } = await letIn(first);
    const visited = await visit("/", { port: first.port, headers: { host, cookie } });
    expect(visited.status).toBe(200);
    return { name: new URL(`http://${host}`).hostname, cookie };
  }
  const before = await letInBeforeRestart();
  await using second = await start();
  const { host } = await letIn(second);

  const refused = await visit("/", { port: second.port, headers: { host, cookie: before.cookie } });

  expect(refused.status).toBe(401);
  expect(new URL(`http://${host}`).hostname).not.toBe(before.name);
}, 20_000);

test("a browser that wasn't let in learns how", async () => {
  const refused = await visit("/");

  expect(refused.status).toBe(401);
  expect(refused.body).toContain("friction open");
});

test("an odd path never leads to another site", async () => {
  const { host, cookie } = await letIn();

  const { status, headers } = await visit("//example.com", { headers: { host, cookie } });

  expect(status).toBe(308);
  expect(headers.location).toBe(`http://${host}/example.com`);
});

const paths = ["/", "/_serverFn/any", "/assets/any.js"];

test.each(paths)("%s without its cookie doesn't let a browser in", async (path) => {
  const { host, cookie } = await letIn();
  const wrong = `${cookie.split("=")[0]}=${"a".repeat(43)}`;

  expect((await visit(path, { headers: { host } })).status).toBe(401);
  expect((await visit(path, { headers: { host, cookie: wrong } })).status).toBe(401);
});

test.each([
  { from: "another site", method: "GET", headers: { origin: "https://friction.example" } },
  { from: "another site", method: "POST", headers: { origin: "https://friction.example" } },
  { from: "an unknown origin", method: "POST", headers: {} },
])("a $method from $from is refused, even with the cookie", async ({ method, headers }) => {
  const { host, cookie } = await letIn();

  for (const path of paths) {
    const refused = await visit(path, { method, headers: { host, cookie, ...headers } });
    expect(refused).toMatchObject({ status: 403, body: "Invalid local request." });
  }
});

test("another site can't use up a link", async () => {
  const { path, headers } = await link();

  const refused = await visit(path, {
    headers: { ...headers, origin: "https://friction.example" },
  });

  expect(refused.status).toBe(403);
  expect((await visit(path, { headers })).status).toBe(200);
});

test("a program that checks a link first doesn't use it up", async () => {
  const { path, headers } = await link();

  const checked = await visit(path, { method: "HEAD", headers });

  expect(checked.setCookie).toBe(undefined);
  expect((await visit(path, { headers })).status).toBe(200);
});

test("no other page can show Friction in a frame", async () => {
  const { host, cookie } = await letIn();

  const { headers } = await visit("/", { headers: { host, cookie } });

  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
});

// MCP clients look for a sign-in service at such addresses. An answer would tell them there is one.
test.each([
  { method: "GET", path: "/mcp", status: 405 },
  { method: "HEAD", path: "/mcp", status: 405 },
  { method: "GET", path: "/.well-known/oauth-protected-resource/mcp", status: 404 },
  { method: "POST", path: "/register", status: 404 },
  { method: "POST", path: "/api/unknown", status: 404 },
  { method: "GET", path: "/open", status: 404 },
])("$method $path still answers $status", async ({ method, path, status }) => {
  expect((await visit(path, { method })).status).toBe(status);
});
