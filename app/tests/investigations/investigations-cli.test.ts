import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { completed, installCodex } from "@friction/analysis/testing";
import { prepareScanner } from "@friction/ingestion/testing";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vite-plus/test";
import { anotherTranscript, transcript } from "../../testing/imports.ts";
import { analysisUnderWay } from "../../testing/analyses.ts";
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
    "\n\nThe analyst ended without an answer that Friction can use.",
  );
});

test("nothing is saved when the analyst can't start", async () => {
  const { cli } = await projectWithSession();
  using _ = installedCodex({ version: "codex-cli 0.100.0" });

  await expect(cli("analyze", "--codex")).rejects.toContain("is older than");

  expect(await cli("investigations", "list")).toContain("No Investigations");
});

test("a question of several lines takes one in the list", async () => {
  const { cli } = await projectWithSession();
  await saved(cli, [], "--question", "How do they plan?\n\nAnd when?");

  expect(await cli("investigations", "list")).toContain("\n  How do they plan? And when?\n");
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

test("an Investigation under way can't be deleted until nobody waits for it any more", async () => {
  const { cli, answering: answer, workspace } = await projectWithSession();
  using analysis = await analysisUnderWay(settings, workspace);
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

/** What a person is asked before removing a Source, and how the command ended after this answer. */
async function removing(
  { answering: answer }: Awaited<ReturnType<typeof projectWithSession>>,
  source: string,
  reply: string,
  meanwhile = async () => {},
) {
  let asked = "";
  const output = await answer(
    async (prompt) => {
      asked = prompt;
      await meanwhile();
      return reply;
    },
    "sources",
    "remove",
    source,
  );
  return { asked, output };
}

test("removing a Source names the Findings that cite it, and keeps them marked", async () => {
  const project = await projectWithSession();
  const { cli, source } = project;
  const id = await saved(cli, [planned(source)]);

  const { asked, output } = await removing(project, source, "remove");

  expect(asked).toContain(
    `\n1 saved Finding would stay, but nobody could check what it says about this Source:\n  The agent planned at once · ${id}\n`,
  );
  expect(asked).toContain("Type remove all to also delete 1 Investigation with 1 Finding.");
  expect(output).toMatch(/^Removed src_.* and 2 Records from Workspace [^,]*$/);
  const shown = await cli("investigations", "show", id);
  expect(shown).toContain(`   It answered without a call.\n     ${source}.R2 (Source removed)\n`);
  expect(shown).toContain("· 1 Source · 2 Records\n");
});

test("removing a Source can delete the Investigations whose Findings cite it", async () => {
  const project = await projectWithSession();
  const { cli, source } = project;
  const other = await project.importSession(anotherTranscript("Plan it again"));
  await saved(cli, [planned(source), planned(other)]);
  await saved(cli, [planned(source)]);
  const kept = await saved(cli, [planned(other)]);

  const { asked, output } = await removing(project, source, "remove all");

  expect(asked).toContain("2 saved Findings would stay, but nobody could check what they say");
  expect(asked).toContain(
    "also delete 2 Investigations with 3 Findings, 1 of which doesn't cite it.",
  );
  expect(output).toMatch(/, and deleted 2 Investigations\.$/);
  const listed = await cli("investigations", "list");
  expect(listed.match(/inv_[\w-]+/g)).toEqual([kept]);
});

test("a long list of Findings that cite a Source is cut short", async () => {
  const project = await projectWithSession();
  await saved(
    project.cli,
    Array.from({ length: 12 }, () => planned(project.source)),
  );

  const { asked, output } = await removing(project, project.source, "");

  expect(asked.match(/The agent planned at once/g)).toHaveLength(10);
  expect(asked).toContain("  and 2 more\n");
  expect(output).toBe("Cancelled. The Source was kept.");
});

test("removing a Source says which Findings about it came too late to be named", async () => {
  const project = await projectWithSession();
  const { cli, source, workspace } = project;
  await saved(cli, [planned(source)]);
  const late: string[] = [];

  const { output } = await removing(project, source, "remove all", async () => {
    late.push(await saved(cli, [planned(source)]));
  });

  expect(output).toMatch(
    /, and deleted 1 Investigation\.\n1 Investigation with Findings about it wasn't deleted\. To delete one, run\n/,
  );
  expect(output).toContain(`investigations delete ${late.join()} --workspace='${workspace}'`);
});

test("a Source can be removed while an analyst works on it", async () => {
  const project = await projectWithSession();
  const { cli, source } = project;
  using dir = mkdtempDisposableSync(join(tmpdir(), "investigations-cli-"));
  const removed = join(dir.path, "removed");
  using _ = installedCodex({
    waitsFor: removed,
    result: JSON.stringify({ findings: [planned(source)] }),
  });
  const analyzing = cli("analyze", "--codex");
  await vi.waitFor(
    async () => expect(await cli("investigations", "list")).toContain("· under way"),
    5000,
  );

  const { asked } = await removing(project, source, "remove");
  writeFileSync(removed, "");

  expect(asked).toContain("If it examines this Source, what it finds would stay.");
  expect(await analyzing).toContain(`     ${source}.R2 (Source removed)\n`);
});

test("a long title of a Finding is cut short", async () => {
  const project = await projectWithSession();
  const { cli, source } = project;
  await saved(cli, [
    { ...planned(source), title: `${"Planned ".repeat(12)}abc${"🗓️".repeat(500)}` },
  ]);

  const { asked } = await removing(project, source, "");

  expect(asked).toMatch(/\n {2}(?:Planned ){12}abc🗓️… · inv_/u);
});

test("a Source that no Finding cites is removed without mention of any", async () => {
  const project = await projectWithSession();

  const { asked, output } = await removing(project, project.source, "remove all");

  expect(asked).not.toContain("Finding");
  expect(output).toBe("Cancelled. The Source was kept.");
});
