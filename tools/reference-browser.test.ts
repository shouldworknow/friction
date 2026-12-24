import { createServer } from "node:http";
import { createServer as createSocketServer } from "node:net";
import { expect, test } from "vite-plus/test";
import { answering, dockerArguments } from "./reference-browser.ts";

test("serves the workspace's Playwright from the image of the same version", () => {
  const args = dockerArguments("/repo", "1.63.0", false);

  expect(args).toContain("mcr.microsoft.com/playwright:v1.63.0-noble");
  expect(args).toContain("/repo:/workspace:ro");
  expect(args.slice(-5)).toEqual([
    "/workspace/node_modules/playwright/cli.js",
    "run-server",
    "--port=3000",
    "--host=0.0.0.0",
    "--unsafe",
  ]);
  expect(args).not.toContain("--detach");
  expect(dockerArguments("/repo", "1.63.0", true)).toContain("--detach");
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
