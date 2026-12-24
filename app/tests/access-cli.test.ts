import { once } from "node:events";
import { createServer } from "node:http";
import { mkdtempDisposableSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import { expect, test, vi } from "vite-plus/test";
import {
  prepareDirectory,
  createDeveloperCredential,
  serverCredentials,
} from "../runtime/local/credentials.ts";
import { identifyProject } from "@friction/cli/testing";
import { executeCli } from "../entrypoints/cli.ts";

test("setup prints project-aware Codex configuration offline without granting access", async ({
  onTestFinished,
}) => {
  vi.stubEnv("CODEX_HOME", undefined);
  onTestFinished(() => {
    vi.unstubAllEnvs();
  });
  using local = mkdtempDisposableSync(join(tmpdir(), "friction-setup-"));
  const result = await Effect.runPromise(
    executeCli(
      join(local.path, "postgres"),
      ["setup", "codex", "--client", "review"],
      local.path,
      5219,
    ),
  );
  expect(result).toContain("~/.codex/config.toml");
  expect(result).toContain("Add or update");
  expect(result).toContain("Use only one [mcp_servers.friction] block");
  expect(result).toContain("Changing --client replaces the client for all projects");
  expect(result).toContain("\n[mcp_servers.friction]\n");
  expect(result).toContain("http://127.0.0.1:5219/mcp");
  expect(result).toContain("http_headers_helper");
  expect(result).toContain("mcp headers --client review");
  expect(result).toMatch(/check \/mcp\b.*workspace current.*Optional.*access grant review/s);
  expect(result).toMatch(/If this project is unlinked.*cli\.ts' init/s);
  expect(result).toContain("cli.ts' access grant review");
  expect(result).toContain("all projects linked to this Workspace");
  expect(result).toContain("future imports");
  expect(result).toContain("setup codex --install-skill --client review");
  await expect(
    Effect.runPromise(executeCli(join(local.path, "postgres"), ["setup", "codex"], local.path, 0)),
  ).rejects.toContain("port");
  expect(readdirSync(local.path)).toEqual([]);
});

async function serve(directory: string) {
  await Effect.runPromise(prepareDirectory(directory, false));
  const credentials = serverCredentials(
    directory,
    await Effect.runPromise(createDeveloperCredential(directory, false)),
  );
  const requests: unknown[] = [];
  let reply: unknown = {};
  let status = 200;
  const server = createServer((request, response) => {
    if (
      !credentials.verifyDeveloper(request.headers.authorization) ||
      request.method !== "POST" ||
      request.url !== "/api/access"
    ) {
      response.writeHead(401).end();
      return;
    }
    let body = "";
    request.setEncoding("utf8").on("data", (chunk: string) => {
      body += chunk;
    });
    request.on("end", () => {
      requests.push(JSON.parse(body));
      response.writeHead(status).end(JSON.stringify(reply));
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error();
  const { port } = address;
  const unpublish = credentials.publish(port);
  return {
    requests,
    respond: (body: unknown, code = 200) => {
      status = code;
      reply = body;
    },
    run: (...args: string[]) =>
      Effect.runPromise(executeCli(directory, args, import.meta.dirname, port)),
    async [Symbol.asyncDispose]() {
      unpublish();
      await server[Symbol.asyncDispose]();
    },
  };
}

test("the helper returns only the selected grant header, or empty JSON when unavailable", async () => {
  using local = mkdtempDisposableSync(join(tmpdir(), "friction-headers-"));
  const directory = join(local.path, "postgres");
  const helper = ["mcp", "headers"];
  expect(await Effect.runPromise(executeCli(directory, helper))).toBe("{}");
  await using api = await serve(directory);
  api.respond({ headers: {} });
  expect(await api.run(...helper)).toBe("{}");
  const bearer = "Bearer 9a7ce24f-6bbc-4a05-aa32-8c8de83aa277." + "a".repeat(64);
  api.respond({ headers: { Authorization: bearer, unrelated: "private" } });
  expect(await api.run(...helper, "--client", "review", "--workspace", "Shared")).toBe(
    JSON.stringify({ Authorization: bearer }),
  );
  expect(api.requests).toEqual([
    {
      action: "headers",
      client: "codex",
      selection: { projectKey: identifyProject(import.meta.dirname).projectKey },
    },
    { action: "headers", client: "review", selection: { name: "Shared" } },
  ]);
  api.respond({ headers: { Authorization: "Bearer " + "b".repeat(64) } });
  expect(await api.run(...helper)).toBe("{}");
});

test("access commands explain scope, repeated grants, recovery and last use in the selected Workspace", async () => {
  using local = mkdtempDisposableSync(join(tmpdir(), "friction-access-"));
  await using api = await serve(join(local.path, "postgres"));
  const workspace = { id: "ba9e8786-afab-4dfb-b903-2cc92ab5e0dc", name: "Team space" };
  const grant = { client: "codex", grantedAt: "2026-01-01", lastUsedAt: null, credential: "ready" };
  const access = (...args: string[]) => api.run("--workspace=Team space", "access", ...args);
  api.respond({ workspace, grants: [grant], changed: true });
  expect(await access("grant", "codex")).toMatch(/codex.*Team space.*future imports/);
  api.respond({ workspace, grants: [grant], changed: false });
  expect(await access("grant", "codex")).toMatch(/already/i);
  expect(await access("list")).toMatch(/codex.*Never/);
  api.respond({
    workspace,
    grants: [{ ...grant, lastUsedAt: "2026-02-01", credential: "missing" }],
    changed: false,
  });
  expect(await access("status", "codex")).toMatch(
    /missing.*2026-02-01.*access revoke codex.*access grant codex/s,
  );
  api.respond({ workspace, grants: [], changed: true });
  expect(await access("revoke", "codex")).toMatch(/revoked.*codex.*Team space/i);
  expect(api.requests.at(-1)).toEqual({
    action: "revoke",
    client: "codex",
    selection: { name: "Team space" },
  });
  api.respond({ workspace, grants: [], changed: false });
  expect(await access("status", "codex")).toContain("No grant");
  expect(await access("list")).toContain("No grants");
});

test.each(["missing", "invalid"])(
  "repeating a grant explains why reads fail when the credential is %s",
  async (credential) => {
    using local = mkdtempDisposableSync(join(tmpdir(), "friction-credential-"));
    await using api = await serve(join(local.path, "postgres"));
    api.respond({
      workspace: { id: "ba9e8786-afab-4dfb-b903-2cc92ab5e0dc", name: "Team space" },
      grants: [{ client: "review", grantedAt: "2026-01-01", lastUsedAt: null, credential }],
      changed: false,
    });
    const output = await api.run("access", "grant", "review");
    expect(output.split("\n")[0]).toBe(
      `A grant exists for review in Workspace Team space, but its credential is ${credential}. Replace it to enable reads.`,
    );
    expect(output).toMatch(/access revoke review.*access grant review/s);
  },
);

test("ambiguous or invalid commands fail before connecting", async ({ onTestFinished }) => {
  using local = mkdtempDisposableSync(join(tmpdir(), "friction-invalid-"));
  vi.stubEnv("CODEX_HOME", join(local.path, "codex"));
  onTestFinished(() => {
    vi.unstubAllEnvs();
  });
  const database = join(local.path, "postgres");
  for (const args of [
    ["access", "grant"],
    ["access", "grant", "!bad"],
    ["access", "grant", "a".repeat(64)],
    ["access", "status", "codex", "--client", "other"],
    ["access", "revoke", "codex", "--workspace", ""],
    ["access", "list", "--workspace=one", "--workspace=two"],
    ["access", "list", "codex"],
    ["mcp", "headers", "--client=a", "--client=b"],
    ["setup", "codex", "--workspace=a"],
    ["setup", "codex", "--unsupported"],
  ]) {
    expect(await Effect.runPromise(Effect.flip(executeCli(database, args)))).toContain("Usage");
  }
  expect(
    await Effect.runPromise(
      Effect.flip(executeCli(database, ["access", "list"], local.path, 4784, true)),
    ),
  ).toContain("dev.ts'");
  expect(await Effect.runPromise(Effect.flip(executeCli(database, ["access", "list"])))).toContain(
    "cli.ts' serve",
  );
});

test("only developer commands display Workspace selection errors", async () => {
  using local = mkdtempDisposableSync(join(tmpdir(), "friction-no-link-"));
  await using api = await serve(join(local.path, "postgres"));
  api.respond({ error: { kind: "WorkspaceUnknown", name: "Team" } }, 400);
  await expect(api.run("access", "list", "--workspace", "Team")).rejects.toMatch(
    /Team.*workspace list/s,
  );
  api.respond({ workspace: { id: "broken", name: "Team" }, grants: [], changed: false });
  await expect(api.run("access", "list")).rejects.toContain("Invalid access response");
  api.respond({ error: { kind: "ProjectUnlinked" } }, 400);
  await expect(api.run("access", "list")).rejects.toMatch(/init.*workspace link/s);
  await expect(api.run("access", "status", "codex")).rejects.toContain("cli.ts' init");
  expect(await api.run("mcp", "headers")).toBe("{}");
  api.respond({}, 401);
  await expect(api.run("access", "list")).rejects.toContain("rejected");
  expect(await api.run("mcp", "headers")).toBe("{}");
});

test("development setup is opt-in and pins its helper to the development instance", async () => {
  using local = mkdtempDisposableSync(join(tmpdir(), "friction-dev-setup-"));
  const setup = (port: number) =>
    Effect.runPromise(
      executeCli(join(local.path, "postgres"), ["setup", "codex"], local.path, port, true),
    );
  const result = await setup(5910);
  expect(result).toContain("Use only one [mcp_servers.friction_dev] block");
  expect(result).toContain("\n[mcp_servers.friction_dev]\n");
  expect(result).toContain("enabled = false");
  expect(result).toContain("codex -c mcp_servers.friction_dev.enabled=true");
  expect(result).toContain("http://127.0.0.1:5910/mcp");
  expect(result).toContain("FRICTION_DEV_PORT=5910");
  expect(result).toContain("FRICTION_DEV_DATA_DIR=");
  expect(result).toContain("--dev mcp headers --client codex");
  expect(result).toContain("cli.ts' --dev access grant codex");
  expect(result).not.toContain("[mcp_servers.friction]");
  expect(readdirSync(local.path)).toEqual([]);
  await expect(setup(0)).rejects.toContain("FRICTION_DEV_PORT");
});
