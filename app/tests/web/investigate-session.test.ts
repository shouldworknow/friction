import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hiddenFromCodex, installCodex } from "@friction/analysis/testing";
import { prepareScanner } from "@friction/ingestion/testing";
import { Schema } from "effect";
import { type Browser, chromium } from "playwright";
import { afterEach, beforeAll, expect, test, vi } from "vite-plus/test";
import { agents, keepSession } from "../../testing/agent-sessions.ts";
import { openFriction } from "../../testing/browser.ts";
import { sandbox, startInProcess } from "../../testing/sandbox.ts";

let browser: Browser;

beforeAll(async () => {
  await prepareScanner();
  browser = await chromium.launch();
  return () => browser.close();
}, 90_000);

afterEach(() => vi.unstubAllEnvs());

const argsOf = Schema.decodeUnknownSync(Schema.Struct({ args: Schema.Array(Schema.String) }));

test("a developer investigates a session in the browser, and deletes what it found", async () => {
  using local = sandbox();
  vi.stubEnv(agents.claude.variable, join(local.home, ".claude"));
  vi.stubEnv(agents.codex.variable, local.home);
  keepSession(local.home, "codex", { directory: "/work/shop", requests: ["Fix it"], day: 20 });
  await using server = await startInProcess(local.dataRoot);
  await using friction = await openFriction(browser, server);
  const { page } = friction;
  using dir = mkdtempDisposableSync(join(tmpdir(), "friction-codex-"));
  const codex = installCodex(dir.path);

  await page.getByRole("textbox", { name: "Name" }).fill("Shop");
  await page.getByRole("button", { name: "Create workspace" }).click();
  await page.getByRole("button", { name: "Import a session" }).click();
  await page.getByRole("link", { name: /Fix it Codex in/ }).click();
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await page.getByText("Session imported").waitFor();
  await page.goto(new URL("/workspaces/Shop/investigations/new", page.url()).href);
  await page.getByRole("combobox", { name: "Analyze with" }).click();
  await page.getByRole("option", { name: "Codex" }).click();
  await page.getByRole("button", { name: "Investigate", exact: true }).click();
  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Delete investigation" }).click();
  await page.getByRole("button", { name: "Delete investigation" }).click();
  await page.getByText("Investigation deleted").waitFor();

  // The data directory holds every Workspace's Records, and the database lets in whoever reaches it.
  const hidden = hiddenFromCodex(argsOf(codex.invocation()).args);
  expect(hidden).toContain(local.dataRoot);
  expect(hidden).toContainEqual(expect.stringMatching(/^\/tmp\/friction-pg-/));
}, 60_000);
