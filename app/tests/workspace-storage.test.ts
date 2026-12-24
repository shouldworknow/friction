import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  linkWorkspace,
  initializeWorkspace,
  resolveWorkspace,
  createWorkspace,
  listWorkspaces,
} from "../testing/workspaces.ts";
import { Effect } from "effect";
import { expect, test } from "vite-plus/test";
import { run } from "../testing/database.ts";

test("created Workspaces retain distinct identities and list by name after restart", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-workspaces-"));
  const [zoo, harbor] = await run(
    data.path,
    Effect.all([createWorkspace("zoo"), createWorkspace("harbor")]),
  );
  expect(zoo.id).not.toBe(harbor.id);
  expect(harbor.name).toBe("harbor");
  expect(await run(data.path, listWorkspaces())).toEqual([harbor, zoo]);
}, 20_000);

test("creation reserves the exact name and never selects a default for a project", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-create-"));
  await run(
    data.path,
    Effect.gen(function* () {
      const harbor = yield* createWorkspace("Harbor");
      yield* createWorkspace("harbor");
      expect(yield* Effect.flip(createWorkspace("Harbor"))).toMatch(/already exists/);
      expect(yield* resolveWorkspace({ type: "name", name: "Harbor" })).toEqual(harbor);
      expect(yield* Effect.flip(resolveWorkspace({ type: "name", name: " HARBOR " }))).toEqual({
        kind: "WorkspaceUnknown",
        name: "HARBOR",
      });
      expect(
        yield* Effect.flip(resolveWorkspace({ type: "project", projectKey: "project" })),
      ).toEqual({
        kind: "ProjectUnlinked",
      });
    }),
  );
}, 20_000);

test("concurrent initializations create one Workspace per project without sharing by name", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-init-"));
  const harbor = await run(
    data.path,
    Effect.gen(function* () {
      const [first, repeated] = yield* Effect.all(
        [initializeWorkspace("one", "harbor"), initializeWorkspace("one", "harbor")],
        { concurrency: 2 },
      );
      expect(repeated).toEqual(first);
      expect(first.name).toBe("harbor");
      const clone = yield* initializeWorkspace("two", "harbor");
      expect(clone.name).toBe("harbor-2");
      expect(yield* listWorkspaces()).toEqual([first, clone]);
      return first;
    }),
  );
  expect(await run(data.path, initializeWorkspace("one", "renamed"))).toEqual(harbor);
}, 20_000);

test("linking shares and replaces a project default only on explicit success", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-link-"));
  await run(
    data.path,
    Effect.gen(function* () {
      const original = yield* initializeWorkspace("one", "harbor");
      const replacement = yield* createWorkspace("other");
      expect(yield* linkWorkspace("two", "harbor")).toEqual(original);
      expect(yield* resolveWorkspace({ type: "name", name: "other" })).toEqual(replacement);
      expect(yield* resolveWorkspace({ type: "project", projectKey: "two" })).toEqual(original);
      expect(yield* linkWorkspace("two", "other")).toEqual(replacement);
      expect(yield* Effect.flip(linkWorkspace("two", "missing"))).toEqual({
        kind: "WorkspaceUnknown",
        name: "missing",
      });
      expect(yield* resolveWorkspace({ type: "project", projectKey: "two" })).toEqual(replacement);
      expect(yield* resolveWorkspace({ type: "project", projectKey: "one" })).toEqual(original);
    }),
  );
}, 20_000);

test("names are trimmed, printable and bounded even after collision suffixes", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-names-"));
  await run(
    data.path,
    Effect.gen(function* () {
      for (const name of ["   ", " -foo", "a\tb", "x\n", "\u001b[0m", "x".repeat(129)]) {
        expect(yield* Effect.flip(createWorkspace(name))).toMatch(/Workspace name/);
      }
      const harbor = yield* createWorkspace(" Harbor team ");
      expect(harbor.name).toBe("Harbor team");
      expect(yield* resolveWorkspace({ type: "name", name: " Harbor team" })).toEqual(harbor);
      const longName = "🌊".repeat(128);
      yield* createWorkspace(longName);
      const other = yield* initializeWorkspace("other", longName);
      expect(other.name).toBe("🌊".repeat(126) + "-2");
    }),
  );
}, 20_000);

test("initialization falls back to a safe available name for unsuitable directory names", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-fallback-"));
  await run(
    data.path,
    Effect.gen(function* () {
      expect((yield* initializeWorkspace("one", "-draft")).name).toBe("workspace");
      expect((yield* initializeWorkspace("two", "")).name).toBe("workspace-2");
    }),
  );
}, 20_000);
