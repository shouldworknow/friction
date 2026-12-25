import { randomUUID } from "node:crypto";
import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import { beforeAll, expect, test } from "vite-plus/test";
import { run } from "../testing/database.ts";
import { openDatabase } from "../testing/sources.ts";
import {
  createWorkspace,
  initializeWorkspace,
  linkWorkspace,
  listWorkspaces,
  resolveWorkspace,
} from "../testing/workspaces.ts";

let database: Awaited<ReturnType<typeof openDatabase>>;

beforeAll(async () => {
  database = await openDatabase();

  return () => database[Symbol.asyncDispose]();
}, 30_000);

const uniqueName = () => `Harbor ${randomUUID()}`;
const findByName = (name: string) => database.run(resolveWorkspace({ type: "name", name }));
const findByProject = (projectKey: string) =>
  database.run(resolveWorkspace({ type: "project", projectKey }));

test("Workspaces are listed by name after a restart", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-restart-"));
  const [zoo, harbor] = await run(
    data.path,
    Effect.all([createWorkspace("zoo"), createWorkspace("harbor")]),
  );

  const afterRestart = await run(data.path, listWorkspaces());

  expect(afterRestart).toEqual([
    { id: harbor.id, name: "harbor" },
    { id: zoo.id, name: "zoo" },
  ]);
}, 20_000);

test("a project keeps its Workspace after a restart, even if it asks for another name", async () => {
  using data = mkdtempDisposableSync(join(tmpdir(), "friction-restart-"));
  const harbor = await run(data.path, initializeWorkspace("project", "harbor"));

  const afterRestart = await run(data.path, initializeWorkspace("project", "renamed"));

  expect(afterRestart).toEqual(harbor);
}, 20_000);

test("two Workspaces can't have the same name", async () => {
  const name = uniqueName();
  await database.run(createWorkspace(name));

  await expect(database.run(createWorkspace(name))).rejects.toMatch(/already exists/);
});

test("names that differ only in case belong to different Workspaces", async () => {
  const name = uniqueName();
  const original = await database.run(createWorkspace(name));
  const lowercase = await database.run(createWorkspace(name.toLowerCase()));

  expect(await findByName(name)).toEqual(original);
  expect(await findByName(name.toLowerCase())).toEqual(lowercase);
  await expect(findByName(name.toUpperCase())).rejects.toEqual({
    kind: "WorkspaceUnknown",
    name: name.toUpperCase(),
  });
});

test("spaces around a name are ignored", async () => {
  const name = uniqueName();

  const workspace = await database.run(createWorkspace(` ${name} `));

  expect(workspace.name).toBe(name);
  expect(await findByName(` ${name}`)).toEqual(workspace);
  await expect(findByName(" Missing ")).rejects.toEqual({
    kind: "WorkspaceUnknown",
    name: "Missing",
  });
});

test.for([
  { problem: "only spaces", name: "   " },
  { problem: "a leading hyphen", name: " -foo" },
  { problem: "a tab", name: "a\tb" },
  { problem: "a trailing line break", name: "x\n" },
  { problem: "an escape sequence", name: "\u001b[0m" },
  { problem: "129 characters", name: "x".repeat(129) },
])("a name with $problem is refused", async ({ name }) => {
  await expect(database.run(createWorkspace(name))).rejects.toMatch(/Workspace name/);
});

test("an emoji counts as one of the 128 characters in a name", async () => {
  const name = "🌊".repeat(128);

  expect(await database.run(createWorkspace(name))).toMatchObject({ name });
});

test("creating a Workspace doesn't link a project to it", async () => {
  await database.run(createWorkspace(uniqueName()));

  await expect(findByProject(randomUUID())).rejects.toEqual({ kind: "ProjectUnlinked" });
});

test("simultaneous initializations of a project create one Workspace", async () => {
  const project = randomUUID();
  const name = uniqueName();

  const initialized = await Promise.all(
    Array.from({ length: 20 }, () => database.run(initializeWorkspace(project, name))),
  );

  const workspaces = await database.run(listWorkspaces());
  const created = workspaces.filter((workspace) => workspace.name.startsWith(name));
  expect(created).toEqual([{ id: created[0]?.id, name }]);
  expect(new Set(initialized.map(({ id }) => id))).toEqual(new Set([created[0]?.id]));
});

test("projects that ask for the same name get separate Workspaces", async () => {
  const name = uniqueName();

  const first = await database.run(initializeWorkspace(randomUUID(), name));
  const second = await database.run(initializeWorkspace(randomUUID(), name));

  expect([first.name, second.name]).toEqual([name, `${name}-2`]);
});

test("a long name is shortened to make room for its number", async () => {
  const name = "🚢".repeat(128);
  await database.run(initializeWorkspace(randomUUID(), name));

  const second = await database.run(initializeWorkspace(randomUUID(), name));

  expect(second.name).toBe(`${"🚢".repeat(126)}-2`);
});

test("a project whose name can't be used gets a Workspace called workspace", async () => {
  const hyphenated = await database.run(initializeWorkspace(randomUUID(), "-draft"));
  const unnamed = await database.run(initializeWorkspace(randomUUID(), ""));

  expect([hyphenated.name, unnamed.name]).toEqual(["workspace", "workspace-2"]);
});

test("projects can share a Workspace", async () => {
  const project = randomUUID();
  const shared = await database.run(initializeWorkspace(randomUUID(), uniqueName()));

  expect(await database.run(linkWorkspace(project, shared.name))).toEqual(shared);

  expect(await findByProject(project)).toEqual(shared);
});

test("linking a project to another Workspace leaves other projects where they are", async () => {
  const project = randomUUID();
  const teammate = randomUUID();
  const shared = await database.run(initializeWorkspace(teammate, uniqueName()));
  await database.run(linkWorkspace(project, shared.name));
  const other = await database.run(createWorkspace(uniqueName()));

  expect(await database.run(linkWorkspace(project, other.name))).toEqual(other);

  expect(await findByProject(project)).toEqual(other);
  expect(await findByProject(teammate)).toEqual(shared);
});

test("a project stays linked if the Workspace it should move to doesn't exist", async () => {
  const project = randomUUID();
  const workspace = await database.run(initializeWorkspace(project, uniqueName()));

  await expect(database.run(linkWorkspace(project, "Missing"))).rejects.toEqual({
    kind: "WorkspaceUnknown",
    name: "Missing",
  });

  expect(await findByProject(project)).toEqual(workspace);
});
