import { existsSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { completed, installCodex } from "@friction/analysis/testing";
import { prepareScanner } from "@friction/ingestion/testing";
import { Effect } from "effect";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vite-plus/test";
import { transcript } from "../../testing/imports.ts";
import { openCli } from "../../testing/source-commands.ts";

let settings: Awaited<ReturnType<typeof openCli>>["settings"];
let createProject: Awaited<ReturnType<typeof openCli>>["createProject"];
const path = process.env["PATH"] ?? "";

beforeAll(async () => {
  await prepareScanner();
  const cli = await openCli();
  ({ settings, createProject } = cli);

  return () => cli[Symbol.asyncDispose]();
}, 90_000);

beforeEach(() => {
  vi.spyOn(process.stderr, "write").mockReturnValue(true);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

/** A project with one Source of two Records. */
async function projectWithSession() {
  const project = await createProject();
  const source = await project.importSession(transcript("Plan the next cycle"));
  return { ...project, source };
}

/** Puts a Codex on the PATH, and keeps the tools that Friction itself needs. */
function installedCodex(reply: Parameters<typeof installCodex>[1]) {
  const dir = mkdtempDisposableSync(join(tmpdir(), "investigations-cli-"));
  installCodex(dir.path, { events: JSON.stringify(completed), ...reply });
  vi.stubEnv("PATH", `${process.env["PATH"] ?? ""}:${path}`);
  return dir;
}

const answering = (...findings: object[]) =>
  installedCodex({ result: JSON.stringify({ findings }) });

const planned = (source: string) => ({
  title: "The agent planned at once",
  summary: "It happened in one session.",
  whatHappened: [{ statement: "It answered without a call.", evidence: [`${source}.R2`] }],
  exceptions: [],
  whyItMatters: "It saved time.",
  whatMightHelp: null,
});

const idIn = (output: string) => /inv_[\w-]+/.exec(output)?.[0] ?? "none";

/** Analyzes with these Findings, and answers with the ID of the saved Investigation. */
async function saved(
  cli: (...args: string[]) => Promise<string>,
  findings: object[],
  ...options: string[]
) {
  using _ = answering(...findings);
  return idIn(await cli("analyze", "--codex", ...options));
}

test("analyze saves an Investigation that show prints again", async () => {
  const { cli, workspace, source } = await projectWithSession();
  using _ = answering(planned(source));

  const analyzed = await cli("analyze", "--codex", "--question", "How do they plan?");
  const id = idIn(analyzed);
  const [findings, footer] = analyzed.split("\n\nSaved. Show it again with\n");
  const shown = await cli("investigations", "show", id);

  expect(footer).toMatch(
    new RegExp(`^ {2}.*cli\\.ts' --dev investigations show ${id} --workspace='${workspace}'$`),
  );
  expect(findings).toContain("1. The agent planned at once\n");
  expect(shown).toMatch(new RegExp(`^Investigation ${id} · 1 Finding\n {2}How do they plan\\?\n`));
  expect(shown.endsWith(`\n\n${findings}`)).toBe(true);
});

test("list shows the latest Investigation first, with what came of each", async () => {
  const { cli, workspace, source } = await projectWithSession();
  const first = await saved(cli, [planned(source)], "--question", "How do they plan?");
  const second = await saved(cli, []);

  const listed = await cli("investigations", "list");

  expect(listed.replaceAll(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, "<time>")).toBe(
    [
      `Workspace ${workspace}`,
      "",
      `Investigation ${second} · 0 Findings`,
      "  Codex CLI · 1 Source · 2 Records · <time>",
      "",
      `Investigation ${first} · 1 Finding`,
      "  How do they plan?",
      "  Codex CLI · 1 Source · 2 Records · <time>",
    ].join("\n"),
  );
});

test("a Workspace without Investigations says so", async () => {
  const { cli, workspace } = await createProject();

  expect(await cli("investigations", "list")).toBe(`No Investigations in Workspace ${workspace}.`);
});

test("an Investigation whose analyst failed is saved without Findings", async () => {
  const { cli } = await projectWithSession();
  using _ = installedCodex({ exitCode: 2 });
  await expect(cli("analyze", "--codex")).rejects.toContain("Codex analysis failed (exit 2).");

  const listed = await cli("investigations", "list");

  expect(listed).toMatch(/^Investigation inv_\S+ · failed$/m);
  expect(await cli("investigations", "show", idIn(listed))).toContain(
    "\n\nThe analyst failed, so there are no Findings.",
  );
});

test("Findings outlive a Source they cite", async () => {
  const { cli, answering: answer, source } = await projectWithSession();
  const id = await saved(cli, [planned(source)]);

  await answer(() => "remove", "sources", "remove", source);

  const shown = await cli("investigations", "show", id);
  expect(shown).toContain(`   It answered without a call.\n     ${source}.R2\n`);
  expect(shown).toContain("· 1 Source · 2 Records\n");
});

test("delete asks first, then deletes the Investigation and keeps its Sources", async () => {
  const { cli, answering: answer, workspace, source } = await projectWithSession();
  const id = await saved(cli, [planned(source)]);
  const prompts: string[] = [];

  const kept = await answer(
    (prompt) => {
      prompts.push(prompt);
      return "";
    },
    "investigations",
    "delete",
    id,
  );
  expect(kept).toBe("Cancelled. The Investigation was kept.");
  expect(prompts[0]).toContain(`Investigation ${id} · 1 Finding\n`);
  expect(prompts[0]).toContain("The Sources it examined will stay.");
  expect(await cli("investigations", "list")).toContain(id);

  const deleted = await answer(() => "delete", "investigations", "delete", id);

  expect(deleted).toBe(`Deleted ${id} from Workspace ${workspace}.`);
  expect(await cli("investigations", "list")).toContain("No Investigations");
  expect(await cli("sources", "list")).toContain(source);
});

test("delete needs a terminal to ask in", async () => {
  const { cli } = await projectWithSession();
  const id = await saved(cli, []);

  await expect(cli("investigations", "delete", id)).rejects.toBe(
    "Deleting an Investigation requires an interactive terminal.",
  );
});

test.for(["show", "delete"])(
  "%s can't reach an Investigation of another Workspace",
  async (action) => {
    const { cli } = await projectWithSession();
    const other = await createProject();
    using _ = answering();
    const id = idIn(await cli("analyze", "--codex"));

    await expect(other.answering(() => "delete", "investigations", action, id)).rejects.toMatch(
      new RegExp(
        `^Investigation not found in Workspace ${other.workspace}\\..*\n .* investigations list `,
      ),
    );
    expect(await cli("investigations", "list")).toContain(id);
  },
);

test("an ID of something else is refused, with where to find the right one", async () => {
  const { cli, source } = await projectWithSession();

  await expect(cli("investigations", "show", source)).rejects.toContain(
    `Invalid Investigation ID "${source}". Use an ID from investigations list, such as inv_<uuid>.`,
  );
});

/** Starts an Analysis whose analyst never answers, as a request that can be given up. */
async function analysisUnderWay(workspace: string) {
  const dir = mkdtempDisposableSync(join(tmpdir(), "investigations-cli-"));
  const started = join(dir.path, "started");
  writeFileSync(
    join(dir.path, "codex"),
    `#!/bin/sh\n[ "$1" = --version ] && echo codex-cli 0.180.0 && exit\n: > "${started}"\nwhile :; do sleep 0.05; done\n`,
    { mode: 0o700 },
  );
  vi.stubEnv("PATH", `${dir.path}:${path}`);
  const leaving = new AbortController();
  const waiting = fetch(`http://127.0.0.1:${settings.port}/api/analyses`, {
    method: "POST",
    headers: {
      authorization: String(await Effect.runPromise(settings.authorization)),
      "content-type": "application/json",
    },
    body: JSON.stringify({
      action: "analyze",
      selection: { type: "name", name: workspace },
      analyst: "codex",
    }),
    signal: leaving.signal,
  });
  await vi.waitFor(() => expect(existsSync(started)).toBe(true), 5000);
  return {
    async leave() {
      leaving.abort();
      await expect(waiting).rejects.toThrow(/abort/i);
    },
    [Symbol.dispose]: () => dir[Symbol.dispose](),
  };
}

test("an Investigation under way can't be deleted until nobody waits for it any more", async () => {
  const { cli, answering: answer, workspace } = await projectWithSession();
  using analysis = await analysisUnderWay(workspace);
  const listed = await cli("investigations", "list");
  const id = idIn(listed);

  expect(listed).toContain(`Investigation ${id} · under way\n`);
  await expect(answer(() => "delete", "investigations", "delete", id)).rejects.toBe(
    "This Investigation is still under way. Wait for it, or stop the command that started it.",
  );

  await analysis.leave();

  await vi.waitFor(
    async () => expect(await cli("investigations", "list")).toContain(`${id} · cancelled\n`),
    5000,
  );
  await answer(() => "delete", "investigations", "delete", id);
  expect(await cli("investigations", "list")).toContain("No Investigations");
});
