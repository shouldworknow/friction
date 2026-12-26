import { expect, test, vi } from "vite-plus/test";
import { credentialScanner } from "./index.ts";

function sampleScanner() {
  const close = vi.fn<() => Promise<void>>(async () => undefined);
  const scanner = { version: "1", detect: async () => [], [Symbol.asyncDispose]: close };
  return { scanner, close };
}

test("rules prepared ahead of an import are compiled once", async () => {
  const { scanner } = sampleScanner();
  const open = vi.fn<() => Promise<typeof scanner>>(async () => scanner);
  const { prepare, detect } = credentialScanner(open);

  await prepare();
  await detect("text");

  expect(open).toHaveBeenCalledOnce();
});

test("an import tries again when preparing failed", async () => {
  const { scanner } = sampleScanner();
  const open = vi
    .fn<() => Promise<typeof scanner>>(async () => scanner)
    .mockRejectedValueOnce(new Error("Unavailable"));
  const { prepare, detect } = credentialScanner(open);

  await prepare();

  expect(await detect("text")).toEqual([]);
});

test("closing doesn't wait for rules that are still compiling", async () => {
  const { scanner, close } = sampleScanner();
  const compiled = Promise.withResolvers<typeof scanner>();
  const shared = credentialScanner(() => compiled.promise);
  const preparing = shared.prepare();

  await shared.close();
  expect(close).not.toHaveBeenCalled();

  compiled.resolve(scanner);
  await preparing;
  expect(close).toHaveBeenCalledOnce();
});

test("closing releases compiled rules", async () => {
  const { scanner, close } = sampleScanner();
  const shared = credentialScanner(async () => scanner);
  await shared.prepare();

  await shared.close();

  expect(close).toHaveBeenCalledOnce();
});
