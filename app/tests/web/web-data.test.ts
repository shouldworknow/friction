import { randomUUID } from "node:crypto";
import { appendFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prepareScanner } from "@friction/ingestion/testing";
import { afterEach, assert, beforeAll, expect, test, vi } from "vite-plus/test";
import { openWebData } from "../../testing/web-data.ts";

let server: Awaited<ReturnType<typeof openWebData>>;

beforeAll(async () => {
  await prepareScanner();
  server = await openWebData();

  return () => server[Symbol.asyncDispose]();
}, 90_000);

afterEach(() => vi.unstubAllEnvs());

function problemOf(answer: object) {
  assert("problem" in answer);
  return answer.problem;
}

/** An empty Workspace, on a computer where neither agent has run yet. */
async function openComputer() {
  const { data } = server;
  const workspace = await server.createWorkspace();
  const { name } = workspace;
  const { keep, root } = server.openHomes();

  async function list(search = "") {
    const found = await data.sessions(name, search);
    assert("sessions" in found);
    return found;
  }

  /** Reviews the latest session. */
  async function review() {
    const [latest] = (await list()).sessions;
    assert(latest);
    const found = await data.review(name, latest.id);
    assert("moments" in found);
    return found;
  }

  async function save() {
    const { id } = await review();
    const saved = await data.confirm(String(id));
    assert("source" in saved);
    return saved;
  }

  return { data, name, workspace, keep, root, list, review, save };
}

test("a Workspace created in the app appears among the others", async () => {
  const { data } = server;
  const name = randomUUID();

  const created = await data.createWorkspace(` ${name} `);

  expect(created).toMatchObject({ name });
  expect(await data.workspaces()).toContainEqual(created);
  expect(await data.createWorkspace(name)).toEqual({
    problem: `There’s already a workspace called “${name}”.`,
  });
  expect(problemOf(await data.createWorkspace("-"))).toContain("Use a name of 1–128 characters");
});

test("sessions of both agents are listed from every directory, latest first", async () => {
  const { keep, list } = await openComputer();
  keep("claude", { day: 20, requests: ["Plan the cycle"], directory: "/work/harbor" });
  keep("codex", { day: 22, requests: ["Adjust capacity"], directory: "/work/orbit" });
  keep("codex", { day: 23, requests: [] });

  expect(await list()).toMatchObject({
    unfinished: false,
    older: false,
    sessions: [
      {
        agent: "codex",
        title: "Adjust capacity",
        directory: "/work/orbit",
        changedAt: "2026-12-22T12:00:00.000Z",
        imported: null,
      },
      {
        agent: "claude",
        title: "Plan the cycle",
        directory: "/work/harbor",
        changedAt: "2026-12-20T12:00:00.000Z",
        imported: null,
      },
    ],
  });
});

test("a search finds sessions by their title and directory, past those listed at first", async () => {
  const { keep, list } = await openComputer();
  keep("claude", { day: 1, requests: ["Plan the cycle"], directory: "/work/orbit" });
  for (let count = 0; count < 51; count++) keep("codex", { day: 2, requests: ["Plan the week"] });

  const all = await list();
  const found = await list("ORBIT plan");

  expect(all.sessions).toHaveLength(50);
  expect(all.older).toBe(true);
  expect(found).toMatchObject({ older: false, sessions: [{ title: "Plan the cycle" }] });
});

test("a session keeps its name while it grows", async () => {
  const { keep, list } = await openComputer();
  const session = { id: randomUUID(), requests: ["Plan the cycle"] };
  keep("claude", { ...session, day: 20 });
  const [before] = (await list()).sessions;
  keep("claude", { ...session, day: 21, requests: ["Plan the cycle", "Adjust capacity"] });

  const [after] = (await list()).sessions;

  expect(after).toMatchObject({ id: before?.id, changedAt: "2026-12-21T12:00:00.000Z" });
});

test("a session is reviewed in full before anything is saved", async () => {
  const { data, name, workspace, keep, review } = await openComputer();
  await workspace.grantAccess("codex");
  keep("claude", { day: 20, requests: ["Plan the cycle"] });

  const reviewed = await review();

  expect(reviewed).toMatchObject({
    workspace: name,
    title: "Plan the cycle",
    agent: "claude",
    source: null,
    from: 1,
    added: 2,
    hiddenCredentials: 0,
    readers: ["codex"],
    exposed: [],
    moments: [
      {
        kind: "request",
        position: 1,
        at: null,
        hidden: 0,
        text: "Plan the cycle",
        shortened: false,
      },
      { kind: "agent", position: 2, at: null, hidden: 0, text: "Done", shortened: false },
    ],
  });
  expect(await data.reviewedRecords(String(reviewed.id), [2, 0, 9])).toEqual([
    { position: 2, kind: "agent", format: "text", content: "Done", truncated: false },
  ]);
  expect(await data.sources(name)).toEqual([]);
});

test("an imported session looks the same as it did under review", async () => {
  const { data, name, keep, list, review } = await openComputer();
  keep("codex", { day: 20, requests: ["Plan the cycle"] });
  const { id, title, moments } = await review();

  const saved = await data.confirm(String(id));

  assert("source" in saved);
  expect(saved.added).toBe(2);
  expect(await data.source(name, saved.source)).toMatchObject({ title, moments });
  expect(await data.sources(name)).toMatchObject([{ id: saved.source, title, agent: "codex" }]);
  expect(await data.records(name, saved.source, [1])).toMatchObject([{ content: title }]);
  expect(await list()).toMatchObject({
    sessions: [{ imported: { source: saved.source, hasNew: false } }],
  });
});

test("a credential is hidden everywhere the session appears", async () => {
  const { data, name, keep, list, review } = await openComputer();
  keep("codex", { day: 20, requests: ["Log in with password=auto_mask"] });

  const listed = await list();
  const reviewed = await review();
  const opened = await data.reviewedRecords(String(reviewed.id), [1, 2]);
  const saved = await data.confirm(String(reviewed.id));
  assert("source" in saved);
  const timeline = await data.source(name, saved.source);
  const records = await data.records(name, saved.source, [1, 2]);

  expect(reviewed.hiddenCredentials).toBe(1);
  expect(timeline?.moments[0]).toMatchObject({ hidden: 1 });
  const everything = JSON.stringify([listed, reviewed, opened, timeline, records]);
  expect(everything).toContain("password=[REDACTED]");
  expect(everything).not.toContain("auto_mask");
  expect((await list("auto_mask")).sessions).toEqual([]);
});

test("a title that a review masked stays masked as the session grows", async () => {
  const { keep, list, review } = await openComputer();
  const id = randomUUID();
  const requests = ["Log in with auto_mask", "Try password=auto_mask"];
  keep("claude", { id, day: 20, requests });
  await review();
  keep("claude", { id, day: 21, requests: [...requests, "Log out"] });

  const { sessions } = await list();

  expect(sessions).toMatchObject([{ title: "Log in with [REDACTED]" }]);
});

test("a title stays masked when the session grew before it was reviewed", async () => {
  const { data, name, keep, list } = await openComputer();
  const id = randomUUID();
  const requests = ["Log in with auto_mask", "Try password=auto_mask"];
  keep("claude", { id, day: 20, requests });
  const [listed] = (await list()).sessions;
  keep("claude", { id, day: 21, requests: [...requests, "Log out"] });
  // Reads the session again without listing it.
  await list("nothing like it");

  await data.review(name, String(listed?.id));

  expect(await list()).toMatchObject({ sessions: [{ title: "Log in with [REDACTED]" }] });
});

test("a session that grew adds only what's new", async () => {
  const { data, name, keep, list, review, save } = await openComputer();
  const session = { id: randomUUID(), requests: ["Plan the cycle"] };
  keep("claude", { ...session, day: 20 });
  const { source } = await save();
  keep("claude", { ...session, day: 21, requests: ["Plan the cycle", "Adjust capacity"] });

  expect(await list()).toMatchObject({ sessions: [{ imported: { source, hasNew: true } }] });
  const reviewed = await review();

  expect(reviewed).toMatchObject({ source, from: 3, added: 2 });
  expect(reviewed.moments).toHaveLength(4);
  expect(await data.confirm(String(reviewed.id))).toEqual({ source, added: 2 });
  expect(await data.source(name, source)).toMatchObject({ moments: reviewed.moments });
});

test("a session with nothing new leads to its Source", async () => {
  const { keep, review, save } = await openComputer();
  keep("codex", { day: 20, requests: ["Plan the cycle"] });
  const { source } = await save();

  expect(await review()).toMatchObject({ id: null, source, added: 0, from: 3 });
});

test("a session that was rewritten since its import can't be added", async () => {
  const { data, name, keep, list, save } = await openComputer();
  const id = randomUUID();
  keep("codex", { day: 20, id, requests: ["Plan the cycle"] });
  await save();
  keep("codex", { day: 21, id, requests: ["Plan the week", "Adjust capacity"] });
  const [session] = (await list()).sessions;

  expect(await data.review(name, String(session?.id))).toEqual({
    problem: "This session no longer matches what was imported from it, so nothing can be added.",
  });
});

test("each Workspace has its own Sources", async () => {
  const { data, keep, save } = await openComputer();
  const other = await server.createWorkspace();
  keep("codex", { day: 20, requests: ["Plan the cycle"] });
  const { source } = await save();

  expect(await data.sources(other.name)).toEqual([]);
  expect(await data.source(other.name, source)).toBeUndefined();
  expect(await data.records(other.name, source, [1])).toEqual([]);
  expect(await data.sessions(other.name, "")).toMatchObject({ sessions: [{ imported: null }] });
});

test("only a listed session can be reviewed", async () => {
  const { data, name, keep, root, list } = await openComputer();
  const path = keep("codex", { day: 20, requests: ["Plan the cycle"] });
  const other = join(root, "other.jsonl");
  writeFileSync(other, "{}");
  const problem = "Friction can’t find this session any more. Look for it in the list again.";

  for (const id of [path, other, "", "../other.jsonl", randomUUID()])
    expect(await data.review(name, id)).toEqual({ problem });

  const [session] = (await list()).sessions;
  rmSync(path);
  expect(await data.review(name, String(session?.id))).toEqual({ problem });
});

test("a session that can't be read any more says why", async () => {
  const { data, name, keep, list } = await openComputer();
  const path = keep("codex", { day: 20, requests: ["Plan the cycle"] });
  const [session] = (await list()).sessions;
  appendFileSync(path, "\nprivate words");

  const problem = problemOf(await data.review(name, String(session?.id)));

  expect(problem).toContain("Can't read line 4");
  expect(problem).not.toContain("private words");
});

test("a review ends once it's confirmed or cancelled", async () => {
  const { data, name, keep, review } = await openComputer();
  keep("codex", { day: 20, requests: ["Plan the cycle"] });
  const ended = { problem: "This review ended before it was saved." };
  const cancelled = String((await review()).id);

  expect(await data.keepReview(cancelled)).toBe(true);
  await data.cancel(cancelled);
  await data.cancel(cancelled);

  expect(await data.keepReview(cancelled)).toBe(false);
  expect(await data.confirm(cancelled)).toEqual(ended);
  expect(await data.reviewedRecords(cancelled, [1])).toEqual(ended);
  expect(await data.sources(name)).toEqual([]);

  const confirmed = String((await review()).id);
  await data.confirm(confirmed);
  expect(await data.confirm(confirmed)).toEqual(ended);
});

test("only the ten reviews used last are kept", async () => {
  const { data, keep, review } = await openComputer();
  keep("codex", { day: 20, requests: ["Plan the cycle"] });
  const used = String((await review()).id);
  const unused = String((await review()).id);
  await data.keepReview(used);

  for (let count = 0; count < 9; count++) await review();

  expect(await data.keepReview(used)).toBe(true);
  expect(await data.keepReview(unused)).toBe(false);
});

test("a review tells whether the session still holds the same, even where the page shows no difference", async () => {
  const { keep, review } = await openComputer();
  const id = randomUUID();
  const long = "Plan the cycle. ".repeat(100);
  keep("codex", { id, day: 20, requests: [`${long}First`] });
  const first = await review();
  const again = await review();
  keep("codex", { id, day: 20, requests: [`${long}Other`] });
  const rewritten = await review();

  expect(again.digest).toBe(first.digest);
  expect(rewritten.moments).toEqual(first.moments);
  expect(rewritten.digest).not.toBe(first.digest);
});

test("a review doesn't save once access to its Workspace changed", async () => {
  const { data, workspace, keep, review } = await openComputer();
  keep("codex", { day: 20, requests: ["Plan the cycle"] });
  const { id } = await review();
  await workspace.grantAccess("claude");

  expect(problemOf(await data.confirm(String(id)))).toContain("changed since this review began");
});

test("an address that names nothing finds nothing", async () => {
  const { data, name } = await openComputer();
  const source = `src_${randomUUID()}`;

  for (const missing of ["Nowhere", "", "-"]) {
    expect(await data.sources(missing)).toBeUndefined();
    expect(await data.source(missing, source)).toBeUndefined();
    expect(await data.records(missing, source, [1])).toEqual([]);
  }
  expect(await data.source(name, source)).toBeUndefined();
  expect(await data.source(name, "' or true")).toBeUndefined();
  expect(await data.sessions("Nowhere", "")).toEqual({
    problem: "There’s no workspace called “Nowhere”.",
  });
});

test("an agent home that can't be found is named", async () => {
  const { data, name, root } = await openComputer();
  vi.stubEnv("CODEX_HOME", `${root}/missing/../codex`);

  expect(await data.sessions(name, "")).toEqual({
    problem:
      "Friction can’t find the folder that CODEX_HOME names. Check it, then restart Friction.",
  });
});

test("a failure that nobody can act on is told without its details", async () => {
  const broken = await server.failingWith(new Error("private words"));
  const words = "Something went wrong. Look for the error in the terminal that runs Friction.";

  expect(await broken.createWorkspace("Harbor")).toEqual({ problem: words });
  await expect(broken.workspaces()).rejects.toThrow(new Error(words));
});
