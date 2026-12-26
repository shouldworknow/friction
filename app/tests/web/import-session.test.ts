import { join } from "node:path";
import { prepareScanner } from "@friction/ingestion/testing";
import { untilReady } from "@friction/web/testing";
import { type Browser, chromium } from "playwright";
import { afterEach, assert, beforeAll, expect, test, vi } from "vite-plus/test";
import { agents, keepSession } from "../../testing/agent-sessions.ts";
import { sandbox, startInProcess } from "../../testing/sandbox.ts";

let browser: Browser;

beforeAll(async () => {
  await prepareScanner();
  browser = await chromium.launch();
  return () => browser.close();
}, 90_000);

afterEach(() => vi.unstubAllEnvs());

test("a developer imports a session in the browser and sees what happened", async () => {
  using local = sandbox();
  const home = join(local.home, ".claude");
  vi.stubEnv(agents.claude.variable, home);
  vi.stubEnv(agents.codex.variable, local.home);
  const credential = `ghp_${"a1B2c3D4e5F6".repeat(3)}`;
  const requests = ["Fix the checkout test", `Publish it with ${credential}`];
  keepSession(home, "claude", { directory: "/work/shop", requests, day: 20 });
  await using server = await startInProcess(local.dataRoot);
  const link = /http:\S+/.exec(await server.run("open"))?.[0];
  assert(link);
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);

  await page.goto(link);
  await page.waitForURL((url) => url.pathname === "/");
  await untilReady(page);
  await page.getByRole("textbox", { name: "Name" }).fill("Shop");
  await page.getByRole("button", { name: "Create workspace" }).click();
  await page.getByRole("button", { name: "Import a session" }).click();
  await page.getByRole("link", { name: /Fix the checkout test Claude Code in/ }).click();
  await page.getByText("This session isn’t imported yet").waitFor();
  await page.getByRole("link", { name: "hid credentials" }).waitFor();
  expect(await page.content()).not.toContain(credential);
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await page.getByText("Session imported").waitFor();

  const lines = page.getByRole("list", { name: "What happened" }).getByRole("listitem");
  expect(await lines.allInnerTexts()).toEqual([
    expect.stringContaining("Fix the checkout test"),
    expect.stringContaining("Done"),
    expect.stringContaining("Publish it with"),
    expect.stringContaining("Done"),
  ]);
  await context.close();
}, 60_000);
