import { untilReady } from "@friction/web/testing";
import type { Browser } from "playwright";
import { assert } from "vite-plus/test";

type Server = { run: (...args: string[]) => Promise<string> };

/** Opens Friction as the CLI's link does, in a browser that keeps nothing afterwards. */
export async function openFriction(browser: Browser, server: Server) {
  const link = /http:\S+/.exec(await server.run("open"))?.[0];
  assert(link);
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  await page.goto(link);
  await page.waitForURL((url) => url.pathname === "/");
  await untilReady(page);
  return { page, [Symbol.asyncDispose]: () => context.close() };
}
