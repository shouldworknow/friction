import { existsSync, mkdirSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { identifyProject } from "@friction/cli/testing";
import { Effect } from "effect";
import { expect, test, vi } from "vite-plus/test";
import { executeCli } from "../entrypoints/cli.ts";
import { sandbox, startInProcess } from "../testing/sandbox.ts";

test("Workspace commands require the server without starting a database", () => {
  using local = sandbox();
  const result = local.run(local.root, "workspace", "list");
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("cli.ts' serve");
  expect(readdirSync(local.home)).toEqual([]);
});

test("help works offline", () => {
  using local = sandbox();
  expect(local.ok(local.root, "--help")).toContain("serve");
  expect(readdirSync(local.home)).toEqual([]);
});

test("development mode points to the development server when offline", () => {
  using local = sandbox();
  expect(local.run(local.root, "--dev", "workspace", "list").stderr).toContain("dev.ts'");
});

test("init from a linked worktree creates one persistent Workspace for the whole repository", async () => {
  using local = sandbox();
  const repo = join(local.root, "harbor");
  const worktree = join(local.root, "another-checkout");
  local.git(local.root, "init", "-q", repo);
  local.git(repo, "commit", "--allow-empty", "-qm", "start");
  local.git(repo, "worktree", "add", "--detach", "-q", worktree);
  await using server = await local.serve();
  expect(server.port).toBeGreaterThan(0);
  const selected = local.ok(worktree, "init");
  expect(selected).toMatch(/^harbor\s+[\da-f-]{36}$/);
  expect(local.ok(repo, "workspace", "current")).toBe(selected);
  expect(local.ok(repo, "init")).toBe(selected);
  expect(local.ok(worktree, "workspace", "list")).toBe(selected);
}, 40_000);

test("an independent clone needs an explicit link, even when it has the same name", async () => {
  using local = sandbox();
  const repo = join(local.root, "harbor");
  const clone = join(local.root, "elsewhere", "harbor");
  local.git(local.root, "init", "-q", repo);
  local.git(repo, "commit", "--allow-empty", "-qm", "start");
  await using server = await local.serve();
  expect(server.port).toBeGreaterThan(0);
  const initial = local.ok(repo, "init");
  local.git(local.root, "clone", "-q", repo, clone);
  const missing = local.run(clone, "workspace", "current");
  expect(missing.status).toBe(1);
  expect(missing.stderr).toMatch(/cli\.ts' init.*cli\.ts' workspace link/s);
  expect(local.ok(clone, "workspace", "link", "harbor")).toBe(initial);
  expect(local.ok(clone, "workspace", "current")).toBe(initial);
}, 40_000);

test("an unlinked project in development gets development commands", async () => {
  using local = sandbox();
  await using servers = new AsyncDisposableStack();
  servers.use(await local.serve(true));

  const { status, stderr } = local.run(local.root, "--dev", "workspace", "current");

  expect(status).toBe(1);
  expect(stderr).toMatch(/cli\.ts' --dev init.*cli\.ts' --dev workspace link <name>/s);
}, 20_000);

test("an unknown Workspace is named in the error, with a command for the same server", async () => {
  using local = sandbox();
  await using dev = await local.serve(true);
  const name = "friction workspace list";

  const { status, stderr } = local.run(
    local.root,
    "--dev",
    "workspace",
    "current",
    "--workspace",
    name,
  );

  expect(status).toBe(1);
  expect(stderr).toContain(`Unknown Workspace "${name}"`);
  expect(stderr).toContain(`FRICTION_DEV_PORT=${dev.port}`);
  expect(stderr).toContain("cli.ts' --dev workspace list");
}, 20_000);

async function openProject() {
  await using setup = new AsyncDisposableStack();
  const local = setup.use(sandbox());
  const directory = join(local.root, "web");
  mkdirSync(directory);
  const server = setup.use(await startInProcess(local.database));
  const opened = setup.move();
  return {
    run: (...args: string[]) =>
      Effect.runPromise(executeCli(local.database, args, directory, server.port)),
    [Symbol.asyncDispose]: () => opened.disposeAsync(),
  };
}

test("init names the Workspace after the directory", async () => {
  await using project = await openProject();
  expect(await project.run("workspace", "list")).toContain("No Workspaces");

  const created = await project.run("init");

  expect(created).toMatch(/^web\s/);
  expect(await project.run("workspace", "list")).toBe(created);
}, 20_000);

test("creating another Workspace leaves the project linked to its own", async () => {
  await using project = await openProject();
  const linked = await project.run("init");

  const other = await project.run("workspace", "create", "Review team");

  expect(other).toMatch(/^Review team\s/);
  expect(await project.run("workspace", "current")).toBe(linked);
  expect(await project.run("workspace", "list")).toBe(`${other}\n${linked}`);
}, 20_000);

test("--workspace selects another Workspace for one command, before or after it", async () => {
  await using project = await openProject();
  const linked = await project.run("init");
  const other = await project.run("workspace", "create", "Review team");

  expect(await project.run("workspace", "current", "--workspace", "Review team")).toBe(other);
  expect(await project.run("--workspace=Review team", "workspace", "current")).toBe(other);

  expect(await project.run("workspace", "current")).toBe(linked);
}, 20_000);

test.for([
  "init extra",
  "workspace init",
  "workspace",
  "workspace list extra",
  "workspace create",
  "workspace link ",
  "workspace link one two",
  "workspace current --workspace",
  "workspace current --workspace=a --workspace=b",
  "init --workspace other",
  "workspace list --unknown",
])("'%s' shows usage without starting a database", async (command) => {
  using local = sandbox();
  const args = command.split(" ");

  await expect(Effect.runPromise(executeCli(local.database, args, local.root))).rejects.toContain(
    "Usage",
  );

  expect(existsSync(local.database)).toBe(false);
});

test("a broken Git directory cannot silently become an unrelated directory association", async () => {
  using local = sandbox();
  const nested = join(local.root, "web", "nested");
  mkdirSync(nested, { recursive: true });
  writeFileSync(join(local.root, "web", ".git"), "gitdir: ../missing\n");
  const error = await Effect.runPromise(
    Effect.flip(executeCli(join(local.home, "postgres"), ["init"], nested)),
  );
  expect(error).toContain("identify the current project");
});

test("replacing a repository in the same location cannot reuse the previous project's link", async () => {
  using local = sandbox();
  const dir = join(local.root, "same-location");
  local.git(local.root, "init", "-q", dir);
  await using server = await startInProcess(local.database);
  const run = (...args: string[]) => executeCli(local.database, args, dir, server.port);
  const original = await Effect.runPromise(run("init"));
  renameSync(dir, join(local.root, "previous"));
  local.git(local.root, "init", "-q", dir);
  expect(await Effect.runPromise(Effect.flip(run("workspace", "current")))).toContain(
    "cli.ts' init",
  );
  expect(await Effect.runPromise(run("init"))).toMatch(/^same-location-2\s/);
  expect(await Effect.runPromise(run("workspace", "link", "same-location"))).toBe(original);
}, 20_000);

test("Git warnings and filesystem boundaries still allow ordinary project directories", () => {
  using local = sandbox();
  const project = join(local.root, "external");
  mkdirSync(project);
  const git = join(local.root, "git");
  writeFileSync(
    git,
    `#!/bin/sh
echo 'git: warning: using /tmp' >&2
echo 'fatal: not a git repository (or any parent up to mount point /)' >&2
exit 128
`,
    { mode: 0o700 },
  );
  vi.stubEnv("PATH", local.root);
  try {
    expect(identifyProject(project).name).toBe("external");
  } finally {
    vi.unstubAllEnvs();
  }
});

function createDamagedRepository(directory: string, git: ReturnType<typeof sandbox>["git"]) {
  const src = join(directory, "src");
  mkdirSync(src, { recursive: true });
  git(directory, "init", "-q");
  renameSync(join(directory, ".git", "HEAD"), join(directory, ".git", "saved"));
  return src;
}

test("a damaged repository isn't mistaken for a plain directory", () => {
  using local = sandbox();
  const src = createDamagedRepository(join(local.root, "service"), local.git);

  expect(() => identifyProject(src)).toThrow(/project/);
});

test("linking from a damaged repository leaves the repository around it unchanged", async () => {
  using local = sandbox();
  const parent = join(local.root, "app");
  const src = createDamagedRepository(join(parent, "service"), local.git);
  local.git(parent, "init", "-q");
  await using server = await startInProcess(local.database);
  const run = (cwd: string, ...args: string[]) =>
    Effect.runPromise(executeCli(local.database, args, cwd, server.port));
  const original = await run(parent, "init");
  await run(parent, "workspace", "create", "Other");

  await expect(run(src, "workspace", "link", "Other")).rejects.toContain(
    "identify the current project",
  );

  expect(await run(parent, "workspace", "current")).toBe(original);
}, 20_000);

test("a bare repository is a project of its own", () => {
  using local = sandbox();
  const bare = join(local.root, "harbor.git");
  local.git(local.root, "init", "--bare", "-q", bare);

  expect(identifyProject(bare).name).toBe("harbor.git");
});

test("a repository inside a bare one is separate, and isn't replaced by it when damaged", () => {
  using local = sandbox();
  const bare = join(local.root, "harbor.git");
  const child = join(bare, "service");
  local.git(local.root, "init", "--bare", "-q", bare);
  local.git(bare, "init", "-q", child);
  expect(identifyProject(child).name).toBe("service");

  renameSync(join(child, ".git", "HEAD"), join(child, ".git", "saved"));

  expect(() => identifyProject(child)).toThrow(/project/);
});
