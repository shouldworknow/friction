import { randomUUID } from "node:crypto";
import { mkdtempDisposableSync } from "node:fs";
import { inspect } from "node:util";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { completed, installCodex } from "@friction/analysis/testing";
import { execute } from "@friction/cli";
import { prepareScanner } from "@friction/ingestion/testing";
import { Effect } from "effect";
import { SqlClient } from "effect/sql";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vite-plus/test";
import { analysisUnderWay } from "../../testing/analyses.ts";
import { runAsOwner } from "../../testing/database.ts";
import { transcript } from "../../testing/imports.ts";
import { runtime } from "../../testing/mcp.ts";
import { save } from "../../testing/sessions.ts";

beforeAll(async () => {
  await prepareScanner();
}, 90_000);

let output: string[];
beforeEach(() => {
  output = [];
  vi.spyOn(process.stderr, "write").mockReturnValue(true);
  vi.spyOn(console, "log").mockImplementation((...line) => void output.push(inspect(line)));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const idIn = (listed: string) => /inv_[\w-]+/.exec(listed)?.[0] ?? "none";
const inHarbor = ["--workspace", "Harbor"] as const;

/** Puts a stand-in for Codex on the PATH, and keeps the tools that Friction itself needs. */
function installedCodex(reply: Parameters<typeof installCodex>[1]) {
  const dir = mkdtempDisposableSync(join(tmpdir(), "friction-codex-"));
  const path = process.env["PATH"] ?? "";
  installCodex(dir.path, reply);
  vi.stubEnv("PATH", `${process.env["PATH"] ?? ""}:${path}`);
  return dir;
}

/** An installation with one Source, which can stop and start again, and be changed meanwhile. */
async function openInstallation() {
  const data = mkdtempDisposableSync(join(tmpdir(), "friction-unfinished-"));
  const serve = () => runtime(data.path);
  await using first = await serve();
  await first.run("workspace", "create", "Harbor");
  const session = join(data.path, "session.jsonl");
  const source = await save(first, session, transcript("Plan the cycle"));
  return {
    source,
    serve,
    changeAsOwner: (change: string) =>
      runAsOwner(
        join(data.path, "postgres"),
        Effect.flatMap(SqlClient.SqlClient, (sql) => sql.unsafe(change)),
      ),
    /** Has a stand-in for Codex find that the agent planned at once. */
    analyze: async (server: Awaited<ReturnType<typeof runtime>>, findsAnything = true) => {
      const finding = {
        title: "The agent planned at once",
        summary: "It happened in one session.",
        whatHappened: [{ statement: "It answered.", evidence: [`${source}.R2`] }],
        exceptions: [],
        whyItMatters: "It saved time.",
        whatMightHelp: null,
      };
      using _ = installedCodex({
        events: JSON.stringify(completed),
        result: JSON.stringify({ findings: [finding].slice(findsAnything ? 0 : 1) }),
      });
      return await server.run("analyze", "--codex", ...inHarbor);
    },
    [Symbol.dispose]: () => data.remove(),
  };
}

test("stopping Friction ends an Analysis at once, which then counts as interrupted", async () => {
  using installation = await openInstallation();
  {
    await using server = await installation.serve();
    using _ = await analysisUnderWay(server.settings, "Harbor");
    const stopping = performance.now();
    await server[Symbol.asyncDispose]();
    expect(performance.now() - stopping).toBeLessThan(10_000);
  }

  await using restarted = await installation.serve();

  expect(await restarted.run("investigations", "list", ...inHarbor)).toMatch(
    /^Investigation inv_\S+ · interrupted$/m,
  );
}, 40_000);

test("Findings that couldn't be saved are still shown, with a warning to keep a copy", async () => {
  using installation = await openInstallation();
  await installation.changeAsOwner(
    "alter table investigation_findings add constraint nothing_fits check (false)",
  );
  await using server = await installation.serve();

  const analyzed = await installation.analyze(server);

  expect(analyzed).toContain("1. The agent planned at once\n");
  expect(analyzed).toMatch(/\n\nFriction couldn't save these Findings\. Keep a copy.*$/);
  expect(output.join("\n")).toContain("investigations.save failed unexpectedly");
  expect(output.join("\n")).not.toContain("planned at once");
  const listed = await server.run("investigations", "list", ...inHarbor);
  expect(listed).toContain("· interrupted\n");
  expect(await server.run("investigations", "show", idIn(listed), ...inHarbor)).toContain(
    "Friction didn't save how this Investigation ended",
  );
}, 40_000);

test("an Analysis that found nothing says so, even if it couldn't be saved", async () => {
  using installation = await openInstallation();
  await installation.changeAsOwner(
    "alter table investigations add constraint never_ends check (outcome is null)",
  );
  await using server = await installation.serve();

  expect(await installation.analyze(server, false)).toMatch(
    /found nothing worth bringing to your attention\.\n\nFriction couldn't save this Investigation\.$/,
  );
}, 40_000);

test.for([
  {
    ending: "fails",
    broken: "alter table investigations add constraint never_ends check (outcome is null)",
    reply: { exitCode: 2 },
    says: "Codex analysis failed (exit 2).",
  },
  {
    ending: "can't start",
    broken: "revoke delete on investigations from friction_app",
    reply: { version: "codex-cli 0.100.0" },
    says: "Codex CLI is older than",
  },
])(
  "an analyst that $ending is explained even if that couldn't be saved",
  { timeout: 40_000 },
  async ({ broken, reply, says }) => {
    using installation = await openInstallation();
    await installation.changeAsOwner(broken);
    await using server = await installation.serve();
    using _ = installedCodex(reply);

    await expect(server.run("analyze", "--codex", ...inHarbor)).rejects.toContain(says);

    expect(output.join("\n")).toContain("investigations.save failed unexpectedly");
    expect(await server.run("investigations", "list", ...inHarbor)).toContain("· interrupted\n");
  },
);

test("a Source goes even if an Investigation can't be deleted with it, and says which stayed", async () => {
  using installation = await openInstallation();
  await installation.changeAsOwner("revoke delete on investigations from friction_app");
  await using server = await installation.serve();
  await installation.analyze(server);
  const id = idIn(await server.run("investigations", "list", ...inHarbor));

  const removal = ["sources", "remove", installation.source, ...inHarbor];
  const removed = await Effect.runPromise(
    execute(server.settings, tmpdir(), removal, () => Effect.succeed("remove all")),
  );

  expect(removed).toMatch(/^Removed src_\S+ and 2 Records from Workspace Harbor\.\n/);
  expect(removed).toContain("1 Investigation with Findings about it wasn't deleted.");
  expect(removed).toMatch(new RegExp(` investigations delete ${id} --workspace='Harbor'$`));
  expect(await server.run("sources", "list", ...inHarbor)).not.toContain(installation.source);
}, 40_000);

test("an Investigation that this version can't read can still be listed and deleted", async () => {
  using installation = await openInstallation();
  {
    await using server = await installation.serve();
    await installation.analyze(server);
  }
  await installation.changeAsOwner(`update investigation_findings set finding = '{"other": 1}'`);
  await using server = await installation.serve();
  const listed = await server.run("investigations", "list", ...inHarbor);
  const id = idIn(listed);

  await expect(server.run("investigations", "show", id, ...inHarbor)).rejects.toContain(
    "can't read this Investigation's Findings",
  );
  // It gets as far as asking, which only a terminal can answer.
  await expect(server.run("investigations", "delete", id, ...inHarbor)).rejects.toContain(
    "requires an interactive terminal",
  );
}, 40_000);

test("a Comparison is listed and shown apart from the question whose Finding it checks", async () => {
  using installation = await openInstallation();
  {
    await using server = await installation.serve();
    await installation.analyze(server);
  }
  const { source } = installation;
  const [comparison, later] = [`inv_${randomUUID()}`, `src_${randomUUID()}`];
  const difference = {
    effect: "improvement",
    title: "The agent looks first",
    summary: "It looked once.",
    situation: "When it planned",
    sources: [
      { source, shown: true, note: "Planned at once", evidence: [`${source}.R2`] },
      { source: later, shown: false, note: "Looked first", evidence: [`${later}.R2`] },
    ],
    whatHappened: [{ statement: "It looked.", evidence: [`${later}.R2`] }],
    wasItTheChange: { explanation: "Probably.", evidence: [`${later}.R2`] },
  };
  // As a Comparison would be saved, whose later Source was removed since.
  await installation.changeAsOwner(`
    with question as (select id, workspace_id, started_at from investigations),
    started as (
      insert into investigations (id, workspace_id, analyst, started_at, ended_at, outcome)
      select '${comparison}', workspace_id, 'codex', started_at + interval '1 second', now(), 'finished'
      from question
    ),
    examined as (
      insert into investigation_sources (investigation_id, position, source_id, records, after_change)
      values ('${comparison}', 1, '${source}', 2, false), ('${comparison}', 2, '${later}', 3, true)
    ),
    checked as (
      insert into investigation_comparisons
      select '${comparison}', 'Told it to look.', id, 1, 0 from question
    )
    insert into investigation_findings (investigation_id, position, finding, effect)
    values ('${comparison}', 1, '${JSON.stringify(difference)}', 'improvement')`);
  await using server = await installation.serve();

  const listed = await server.run("investigations", "list", ...inHarbor);
  const shown = await server.run("investigations", "show", comparison, ...inHarbor);

  const headline = `Investigation ${comparison} · 1 Improvement\n  Change: Told it to look.\n`;
  expect(listed).toContain(headline);
  expect(listed).toMatch(/\n\nInvestigation inv_\S+ · 1 Finding\n {2}Codex CLI/);
  expect(shown).toContain(headline);
  expect(shown).toContain("   Improvement · 1 of 1 before · 0 of 1 after\n");
  expect(shown).toContain(`   After: Looked first\n     ${later}.R2 (Source removed)\n`);
}, 40_000);
