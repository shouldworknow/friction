import { randomUUID } from "node:crypto";
import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PermissionRefused } from "@friction/access/core";
import { developer } from "@friction/access/testing";
import { openSessionImports } from "@friction/ingestion";
import { prepareScanner } from "@friction/ingestion/testing";
import { Effect, Exit, Scope } from "effect";
import { beforeAll, expect, test, vi } from "vite-plus/test";
import { type Agent, keepSession, type Session } from "../../testing/agent-sessions.ts";
import { openDatabase } from "../../testing/sources.ts";

const scope = Scope.makeUnsafe();
let database: Awaited<ReturnType<typeof openDatabase>>;
let imports: Effect.Success<ReturnType<typeof openSessionImports>>;

beforeAll(async () => {
  await prepareScanner();
  database = await openDatabase();
  imports = await database.run(Scope.provide(openSessionImports(), scope));

  return async () => {
    await Effect.runPromise(Scope.close(scope, Exit.void));
    await database[Symbol.asyncDispose]();
  };
}, 90_000);

/** An empty Workspace, on a computer where neither agent has run yet. */
async function openComputer() {
  const { everywhere, reviews } = imports;
  const { id, name } = await database.createWorkspace();
  const root = mkdtempDisposableSync(join(tmpdir(), "friction-homes-"));
  const homes = { claude: join(root.path, "claude"), codex: join(root.path, "codex") };
  const resolution = developer.installation("workspaces.resolve");
  const authorize = () => developer.authorize("ingestion.importSession", id);
  const selection = { type: "name", name } as const;

  return {
    keep: (agent: Agent, session: Omit<Session, "directory"> & { directory?: string }) =>
      keepSession(homes[agent], agent, { directory: "/work/harbor", ...session }),
    list: (search = "") =>
      database.run(everywhere.list(resolution, authorize, selection, homes, search)),
    review: (session = "", authorized = authorize) =>
      database.run(everywhere.review(resolution, authorized, selection, session)),
    read: (review: string, ...positions: number[]) =>
      database.run(reviews.read(authorize, review, positions)),
    confirm: (review: string) => database.run(reviews.confirm(authorize, review)),
    [Symbol.dispose]: () => root[Symbol.dispose](),
  };
}

test("sessions of both agents are listed from every directory, latest first", async () => {
  using computer = await openComputer();
  computer.keep("claude", { day: 20, requests: ["Plan the cycle"] });
  computer.keep("codex", { day: 22, requests: ["Adjust capacity"], directory: "/work/orbit" });
  computer.keep("codex", { day: 23, requests: [] });

  expect(await computer.list()).toMatchObject({
    unfinished: false,
    older: false,
    sessions: [
      { agent: "codex", title: "Adjust capacity", directory: "/work/orbit", imported: null },
      { agent: "claude", title: "Plan the cycle", directory: "/work/harbor", imported: null },
    ],
  });
});

test("a search finds sessions past those listed at first", async () => {
  using computer = await openComputer();
  computer.keep("claude", { day: 1, requests: ["Plan the cycle"], directory: "/work/orbit" });
  for (let count = 0; count < 51; count++)
    computer.keep("codex", { day: 2, requests: ["Plan the week"] });

  const all = await computer.list();
  const found = await computer.list("ORBIT plan");

  expect(all.sessions).toHaveLength(50);
  expect(all.older).toBe(true);
  expect(found).toMatchObject({ older: false, sessions: [{ title: "Plan the cycle" }] });
});

test("a session is reviewed in full, and a later import adds only what's new", async () => {
  using computer = await openComputer();
  const id = randomUUID();
  computer.keep("claude", { id, day: 20, requests: ["Plan the cycle"] });
  const [listed] = (await computer.list()).sessions;
  const first = await computer.review(listed?.id);
  const { sourceId } = await computer.confirm(String(first.previewId));
  computer.keep("claude", { id, day: 21, requests: ["Plan the cycle", "Adjust capacity"] });

  const [grown] = (await computer.list()).sessions;
  const second = await computer.review(grown?.id);
  const records = await computer.read(String(second.previewId), 1, 3);

  expect(first).toMatchObject({ title: "Plan the cycle", from: 1, added: 2 });
  expect(grown).toMatchObject({ id: listed?.id, imported: { source: sourceId, hasNew: true } });
  expect(second).toMatchObject({ sourceId, from: 3, added: 2 });
  expect(second.moments).toHaveLength(4);
  expect(records.map(({ content }) => content)).toEqual(["Plan the cycle", "Adjust capacity"]);
});

test("reading a session's Records gives its review ten more minutes", async () => {
  using computer = await openComputer();
  computer.keep("claude", { day: 20, requests: ["Plan the cycle"] });
  const [listed] = (await computer.list()).sessions;
  const review = String((await computer.review(listed?.id)).previewId);
  const opened = performance.now();
  using clock = vi.spyOn(performance, "now");

  clock.mockReturnValue(opened + 9 * 60_000);
  await computer.read(review, 1);
  clock.mockReturnValue(opened + 18 * 60_000);

  expect(await computer.confirm(review)).toMatchObject({ added: 2 });
});

test("permission for another Workspace is checked before the session is looked up", async () => {
  using computer = await openComputer();
  const other = await database.createWorkspace();

  await expect(
    computer.review("unlisted", () => developer.authorize("ingestion.importSession", other.id)),
  ).rejects.toBeInstanceOf(PermissionRefused);
});

const givenAwayLater = ["Log in with auto_mask", "Try password=auto_mask"];

test("a title that a review masked stays masked as the session grows", async () => {
  using computer = await openComputer();
  const id = randomUUID();
  computer.keep("claude", { id, day: 20, requests: givenAwayLater });
  const [listed] = (await computer.list()).sessions;
  await computer.review(listed?.id);
  computer.keep("claude", { id, day: 21, requests: [...givenAwayLater, "Log out"] });

  expect(await computer.list()).toMatchObject({
    sessions: [{ id: listed?.id, title: "Log in with [REDACTED]" }],
  });
});

test("a title stays masked when the session grew before it was reviewed", async () => {
  using computer = await openComputer();
  const id = randomUUID();
  computer.keep("claude", { id, day: 20, requests: givenAwayLater });
  const [listed] = (await computer.list()).sessions;
  computer.keep("claude", { id, day: 21, requests: [...givenAwayLater, "Log out"] });
  // Reads the session again without listing it.
  await computer.list("nothing like it");
  await computer.review(listed?.id);

  expect(await computer.list()).toMatchObject({ sessions: [{ title: "Log in with [REDACTED]" }] });
});

test("a title that a review masked is masked in every file of its conversation", async () => {
  using computer = await openComputer();
  const id = randomUUID();
  computer.keep("codex", { id, day: 20, requests: givenAwayLater });
  computer.keep("codex", { id, day: 21, requests: givenAwayLater });
  const [listed] = (await computer.list()).sessions;
  await computer.review(listed?.id);

  const { sessions } = await computer.list();

  expect(sessions.map(({ title }) => title)).toEqual([
    "Log in with [REDACTED]",
    "Log in with [REDACTED]",
  ]);
});
