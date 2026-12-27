import { randomUUID } from "node:crypto";
import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { installCodex } from "@friction/analysis/testing";
import { assert, afterEach, beforeAll, expect, test, vi } from "vite-plus/test";
import { installEndlessAnalyst } from "../../testing/analyses.ts";
import { answer, lookup, lookupResult, request, session } from "../../testing/sources.ts";
import { openWebData } from "../../testing/web-data.ts";

let server: Awaited<ReturnType<typeof openWebData>>;

beforeAll(async () => {
  server = await openWebData();

  return () => server[Symbol.asyncDispose]();
}, 30_000);
afterEach(() => {
  vi.unstubAllEnvs();
});

async function openWorkspace() {
  const workspace = await server.createWorkspace();
  const imported = await workspace.importSession(session(request, lookup, lookupResult, answer));
  const asked = {
    question: "Do agents look first?",
    sources: [imported.source.id],
    analyst: "codex" as const,
  };
  return { workspace, asked, start: () => server.data.startInvestigation(workspace.name, asked) };
}

function idOf(started: Awaited<ReturnType<typeof server.data.startInvestigation>>) {
  assert("id" in started, JSON.stringify(started));
  return started.id;
}

const matching = (words: RegExp): unknown => expect.stringMatching(words);

const anotherUnderWay = {
  problem: "Another investigation is under way in this workspace. Wait for it, or stop it first.",
};

test("an Investigation goes on after it started, until the person stops it", async () => {
  using _ = installEndlessAnalyst();
  const { workspace, start } = await openWorkspace();
  const { data } = server;

  const id = idOf(await start());

  expect(await data.investigation(workspace.name, id)).toMatchObject({
    question: "Do agents look first?",
    progress: "underWay",
    underWay: { checkingSeconds: null },
  });
  expect(await start()).toEqual(anotherUnderWay);
  expect(await data.deleteInvestigation(workspace.name, id)).toEqual({
    problem: "It’s still under way. Wait for it, or stop it first.",
  });

  const other = await server.createWorkspace();
  expect(await data.stopInvestigation(other.name, id)).toBeUndefined();
  expect(await data.investigation(workspace.name, id)).toMatchObject({ progress: "underWay" });

  expect(await data.stopInvestigation(workspace.name, id)).toBeUndefined();
  expect(await data.investigation(workspace.name, id)).toMatchObject({
    progress: "cancelled",
    underWay: null,
  });
  expect(await data.stopInvestigation(workspace.name, id)).toBeUndefined();
  expect(await data.investigations(workspace.name)).toHaveLength(1);
});

test("Workspaces each have their own analysis under way", async () => {
  using _ = installEndlessAnalyst();
  const [first, second] = [await openWorkspace(), await openWorkspace()];

  const [one, two] = [idOf(await first.start()), idOf(await second.start())];

  expect(await server.data.investigations(second.workspace.name)).toMatchObject([
    { id: two, progress: "underWay" },
  ]);
  await server.data.stopInvestigation(first.workspace.name, one);
  await server.data.stopInvestigation(second.workspace.name, two);
});

test("an Investigation that finishes on its own shows its Findings", async () => {
  using dir = mkdtempDisposableSync(`${tmpdir()}/friction-codex-`);
  const codex = installCodex(dir.path);
  const { workspace, start } = await openWorkspace();

  const id = idOf(await start());

  await vi.waitFor(async () =>
    expect(await server.data.investigation(workspace.name, id)).toMatchObject({
      progress: "finished",
      findings: [],
    }),
  );
  expect(JSON.stringify(codex.invocation())).toContain(server.hidden);
});

test("an Investigation shows when its analyst checks what it found", async () => {
  using dir = mkdtempDisposableSync(`${tmpdir()}/friction-codex-`);
  installCodex(dir.path, { neverVerifies: true });
  const { workspace, start } = await openWorkspace();

  const id = idOf(await start());

  await vi.waitFor(async () =>
    expect(await server.data.investigation(workspace.name, id)).toMatchObject({
      underWay: { lookingSeconds: 0, checkingSeconds: 0 },
    }),
  );
  await server.data.stopInvestigation(workspace.name, id);
});

test("an analyst that fails after it started leaves an Investigation that says so", async () => {
  using dir = mkdtempDisposableSync(`${tmpdir()}/friction-codex-`);
  installCodex(dir.path, { exitCode: 1 });
  const { workspace, start } = await openWorkspace();

  const id = idOf(await start());

  await vi.waitFor(async () =>
    expect(await server.data.investigation(workspace.name, id)).toMatchObject({
      progress: "failed",
    }),
  );
});

test("an Investigation stays when its analyst is gone before it checks what it found", async () => {
  using dir = mkdtempDisposableSync(`${tmpdir()}/friction-codex-`);
  installCodex(dir.path, { goneOnceDrafted: true });
  const { workspace, start } = await openWorkspace();

  const id = idOf(await start());

  await vi.waitFor(async () =>
    expect(await server.data.investigation(workspace.name, id)).toMatchObject({
      progress: "failed",
    }),
  );
});

test("too many Records are refused, with the largest Source to leave out", async () => {
  const { workspace, asked } = await openWorkspace();
  const long = Array.from({ length: 30 }, () => ({
    ...request,
    text: "Look again. ".repeat(3500),
  }));
  const imported = await workspace.importSession({
    ...session({ ...request, text: "Read everything" }, ...long),
    externalId: randomUUID(),
  });

  const refused = await server.data.startInvestigation(workspace.name, {
    ...asked,
    sources: [...asked.sources, imported.source.id],
  });

  expect(refused).toEqual({
    problem: matching(
      /^These sources hold 1\.\d million .* Choose fewer\. The largest, “Read everything”, holds 1,\d{3},\d{3} characters\.$/,
    ),
  });
  expect(await server.data.investigations(workspace.name)).toEqual([]);
});

test("an analyst that can't start leaves nothing, and says what to do", async () => {
  using dir = mkdtempDisposableSync(`${tmpdir()}/friction-codex-`);
  const { workspace, asked, start } = await openWorkspace();
  const { data } = server;

  installCodex(dir.path, { version: "codex-cli 0.1.0" });
  expect(await start()).toMatchObject({
    problem:
      "Friction can’t keep this version of Codex CLI away from your other files. Update it to 0.133.0 or newer, or choose the other one.",
  });
  vi.stubEnv("PATH", dir.path);
  expect(
    await data.startInvestigation(workspace.name, { ...asked, analyst: "claude" }),
  ).toMatchObject({
    problem:
      "Claude Code isn’t installed where Friction runs. Install it and sign in, or choose the other one.",
  });

  expect(await data.investigations(workspace.name)).toEqual([]);
});

test("an analyst that fails before anything was sent still leaves an Investigation", async () => {
  using dir = mkdtempDisposableSync(`${tmpdir()}/friction-codex-`);
  // Friction asks for the version first.
  writeFileSync(join(dir.path, "codex"), "#!/bin/sh\nexit 3\n", { mode: 0o700 });
  vi.stubEnv("PATH", dir.path);
  const { workspace, start } = await openWorkspace();

  const id = idOf(await start());

  expect(await server.data.investigation(workspace.name, id)).toMatchObject({
    progress: "failed",
  });
});

test.for([
  ["a question that's too long", { question: "why".repeat(667) }, /^Ask in at most 2,000/],
  ["a control character", { question: "why\u0000" }, /without control characters/],
  ["no Source", { sources: [] }, /^Choose at least one source/],
  ["a Source that's gone", { sources: [`src_${randomUUID()}`] }, /^Some of these sources are gone/],
] as const)("%s is refused before anything is sent", async ([, wrong, problem]) => {
  const { workspace, asked } = await openWorkspace();
  const given = { ...asked, sources: [...asked.sources], ...wrong };

  const refused = await server.data.startInvestigation(workspace.name, {
    ...given,
    sources: [...given.sources],
  });

  expect(refused).toEqual({ problem: matching(problem) });
  expect(await server.data.investigations(workspace.name)).toEqual([]);
});
