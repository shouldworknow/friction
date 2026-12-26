import { mkdtempDisposableSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import { afterEach, expect, test, vi } from "vite-plus/test";
import { fakeOpener } from "../../testing/opener.ts";
import { openInBrowser } from "./browser.ts";

afterEach(() => vi.unstubAllEnvs());

const link = "http://127.0.0.1:4783/open?ticket=secret";

test("other users can't see a link that lets a browser in", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-browser-"));
  const opened = fakeOpener(data.path);

  await Effect.runPromise(openInBrowser(data.path)(link));

  const file = await opened();
  expect(file).not.toContain("secret");
  expect(readFileSync(file, "utf8")).toContain(link);
  expect(statSync(file).mode & 0o777).toBe(0o600);
});

test("a computer without a browser can still use the printed link", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-browser-"));
  vi.stubEnv("PATH", data.path);

  await expect(Effect.runPromise(openInBrowser(data.path)(link))).resolves.toBe(undefined);
});
