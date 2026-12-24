import { createServer } from "node:http";
import { createServer as createSocketServer } from "node:net";
import { expect, test } from "vite-plus/test";
import { answering, dockerArguments } from "./reference-browser.ts";

const sources = {
  playwright: "/repo/playwright",
  playwrightCore: "/repo/playwright-core",
  version: "1.63.0",
  fonts: "/repo/tools/reference-browser.fonts.conf",
};

test("serves the workspace's Playwright, and nothing else of it, from the image of its version", () => {
  const args = dockerArguments(sources, "/secret/");

  expect(args).toContain("mcr.microsoft.com/playwright:v1.63.0-noble");
  expect(args.filter((arg) => arg.startsWith("--volume="))).toEqual([
    "--volume=/repo/playwright:/reference/node_modules/playwright:ro",
    "--volume=/repo/playwright-core:/reference/node_modules/playwright-core:ro",
    "--volume=/repo/tools/reference-browser.fonts.conf:/etc/fonts/local.conf:ro",
  ]);
});

test("reaches the browser only from this machine, at the path given, as in CI", () => {
  const args = dockerArguments(sources, "/secret/");

  expect(args).toContain("--publish=127.0.0.1:3000:3000");
  expect(args).toContain("--path=/secret/");
  expect(args).toContain("--platform=linux/amd64");
  expect(args).not.toContain("--unsafe");
});

test("waits until the browser server answers", async () => {
  await using server = await listen(createServer((_, response) => response.end()));

  await expect(answering(server.address().port, 1000)).resolves.toBeUndefined();
});

test("keeps waiting while the port accepts connections but nothing answers", async () => {
  await using server = await listen(createSocketServer((socket) => socket.destroy()));
  const { port } = server.address();

  await expect(answering(port, 300)).rejects.toThrow(`Nothing answered on port ${port} in time.`);
});

async function listen(server: ReturnType<typeof createSocketServer>) {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    address: () => {
      const address = server.address();
      if (address === null || typeof address === "string")
        throw new Error("Not listening on a port.");
      return address;
    },
    [Symbol.asyncDispose]: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
