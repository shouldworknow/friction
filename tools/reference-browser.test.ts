import { createServer, request } from "node:http";
import { createServer as createSocketServer } from "node:net";
import { expect, test } from "vite-plus/test";
import {
  answering,
  containerName,
  dockerArguments,
  image,
  reusableSecret,
} from "./reference-browser.ts";
import { forwardedLine } from "./reference-browser.server.ts";

const sources = {
  playwright: "/repo/playwright",
  playwrightCore: "/repo/playwright-core",
  version: image.version,
  tools: "/repo/tools",
};

test("serves the workspace's Playwright, and nothing else of it, from the pinned image", () => {
  const args = dockerArguments("browser", sources);

  expect(args).toContain(`mcr.microsoft.com/playwright:v${image.version}-noble@${image.digest}`);
  expect(args.filter((arg) => arg.startsWith("--volume="))).toEqual([
    "--volume=/repo/playwright:/reference/node_modules/playwright:ro",
    "--volume=/repo/playwright-core:/reference/node_modules/playwright-core:ro",
    "--volume=/repo/tools/reference-browser.server.ts:/reference/server.ts:ro",
    "--volume=/repo/tools/reference-browser.fonts.conf:/etc/fonts/local.conf:ro",
  ]);
  expect(args).toContain("--publish=127.0.0.1::3000");
  expect(args).toContain("--platform=linux/amd64");
});

test("isolates the browser on its own network, without privileges", () => {
  const args = dockerArguments("browser", sources);

  expect(args).toContain("--network=browser");
  expect(args).toEqual(
    expect.arrayContaining(["--cap-drop=ALL", "--security-opt=no-new-privileges", "--user=pwuser"]),
  );
  // The secret's value comes from the environment, not the command line.
  expect(args).toContain("--env=FRICTION_REFERENCE_SECRET");
});

// The configuration labels a browser would be started with.
const labels = (changed: Partial<typeof sources>) =>
  dockerArguments("browser", { ...sources, ...changed }).filter((arg) =>
    arg.startsWith("--label="),
  );

test("labels the browser with how it was started, to replace one started otherwise", () => {
  expect(labels({})).toEqual([
    expect.stringMatching(/^--label=friction\.configuration=[0-9a-f]{64}$/u),
  ]);
  expect(labels({})).toEqual(labels({}));
  expect(labels({ playwright: "/elsewhere/playwright" })).not.toEqual(labels({}));
});

test("refuses an image for another Playwright", () => {
  expect(() => dockerArguments("browser", { ...sources, version: "9.9.9" })).toThrow(
    `Playwright is 9.9.9, but the reference browser's image is for ${image.version}.`,
  );
});

test("names a browser after its checkout", () => {
  expect(containerName("/a")).toBe(containerName("/a"));
  expect(containerName("/a")).not.toBe(containerName("/b"));
  expect(containerName("/a")).toMatch(/^friction-reference-browser-[0-9a-f]{12}$/);
});

// A browser as `docker inspect` would describe it, started with this checkout's arguments.
const inspected = (changes: { running?: boolean; label?: string; env?: string[] } = {}) => {
  const started = labels({}).join("").split("=").at(-1) ?? "";
  return {
    State: { Running: changes.running ?? true },
    Config: {
      Env: changes.env ?? ["PATH=/usr/bin", "FRICTION_REFERENCE_SECRET=secret"],
      Labels: { "friction.configuration": changes.label ?? started },
    },
  };
};

test("reuses a running browser started the same way, with its secret", () => {
  const args = dockerArguments("browser", sources);

  expect(reusableSecret(inspected(), args)).toBe("secret");
  expect(reusableSecret(inspected({ running: false }), args)).toBeUndefined();
  expect(reusableSecret(inspected({ label: "0".repeat(64) }), args)).toBeUndefined();
  expect(reusableSecret(inspected({ env: [] }), args)).toBeUndefined();
});

test("forwards only requests to the secret path, to Playwright's root", () => {
  const secret = "s".repeat(32);

  expect(forwardedLine(`GET /${secret} HTTP/1.1`, secret)).toBe("GET / HTTP/1.1");
  expect(forwardedLine(`GET /${secret}?a=1 HTTP/1.1`, secret)).toBe("GET /?a=1 HTTP/1.1");
  for (const path of ["/", "/json", `/${secret}/json`, `/${secret}x`, `/x${secret}`, secret]) {
    expect(forwardedLine(`GET ${path} HTTP/1.1`, secret)).toBeUndefined();
  }
  expect(forwardedLine("GET", secret)).toBeUndefined();
});

test("waits until the browser server answers", async () => {
  await using server = await listen(createServer((_, response) => response.end()));

  await expect(answering(server.url(), 1000)).resolves.toBeUndefined();
});

test("keeps waiting while the port accepts connections but nothing answers", async () => {
  await using closing = await listen(createSocketServer((socket) => socket.destroy()));
  await using silent = await listen(createSocketServer(() => {}));

  for (const url of [closing.url(), silent.url()]) {
    await expect(answering(url, 300)).rejects.toThrow(`Nothing answered at ${url} in time.`);
  }
});

test("stops waiting once the browser stops", async () => {
  await using closing = await listen(createSocketServer((socket) => socket.destroy()));

  await expect(answering(closing.url(), 60_000, () => false)).rejects.toThrow(
    "The reference browser stopped.",
  );
});

// The browser the story tests use, where it's running, as in CI.
// Empty, as CI would set it if the launcher printed nothing, is unset.
const { FRICTION_REFERENCE_BROWSER: given } = process.env;
const endpoint = given === "" ? undefined : given;

const upgrade = {
  connection: "Upgrade",
  upgrade: "websocket",
  "sec-websocket-version": "13",
  "sec-websocket-key": "dGhlIHNhbXBsZSBub25jZQ==",
};

test.skipIf(endpoint === undefined)(
  "the reference browser turns away all but its tests",
  async () => {
    const { port, pathname } = new URL(`${endpoint}`);
    const statuses = await Promise.all([
      // Without the secret, even from this machine, as a page on localhost would be.
      status(port, "/json", {}),
      status(port, "/", { ...upgrade, origin: "http://localhost:6006" }),
      // With it, from a page elsewhere.
      status(port, pathname, { ...upgrade, origin: "https://attacker.example" }),
      status(port, pathname, { host: "attacker.example" }),
      // With it, as the tests connect.
      status(port, pathname, upgrade),
    ]);

    expect(statuses).toEqual([403, 403, 403, 403, 101]);
  },
);

function status(port: string, path: string, headers: Record<string, string>) {
  return new Promise<number | undefined>((resolve, reject) => {
    const sent = request({ host: "127.0.0.1", port, path, headers }, (response) => {
      response.resume();
      resolve(response.statusCode);
    });
    sent.on("upgrade", (_, socket) => {
      socket.destroy();
      resolve(101);
    });
    sent.on("error", reject);
    sent.end();
  });
}

async function listen(server: ReturnType<typeof createSocketServer>) {
  const sockets = new Set<{ destroy: () => void }>();
  server.on("connection", (socket) => sockets.add(socket));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    url: () => {
      const address = server.address();
      if (address === null || typeof address === "string")
        throw new Error("Not listening on a port.");
      return `http://127.0.0.1:${address.port}/`;
    },
    [Symbol.asyncDispose]: () =>
      new Promise<void>((resolve) => {
        for (const socket of sockets) socket.destroy();
        server.close(() => resolve());
      }),
  };
}
