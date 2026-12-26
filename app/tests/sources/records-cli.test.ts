import { execFile } from "node:child_process";
import { join } from "node:path";
import { promisify } from "node:util";
import { prepareScanner } from "@friction/ingestion/testing";
import { Schema } from "effect";
import { beforeAll, expect, test } from "vite-plus/test";
import { sessionId, transcript } from "../../testing/imports.ts";
import { multiServer } from "../../testing/sessions.ts";
import { openCli } from "../../testing/source-commands.ts";

type Cli = Awaited<ReturnType<typeof openCli>>;
let settings: Cli["settings"];
let createProject: Cli["createProject"];

beforeAll(async () => {
  await prepareScanner();
  const cli = await openCli();
  ({ settings, createProject } = cli);

  return () => cli[Symbol.asyncDispose]();
}, 90_000);

const fromScript = (directory: string, ...args: string[]) =>
  promisify(execFile)(
    process.execPath,
    [join(import.meta.dirname, "../../entrypoints/cli.ts"), "--dev", ...args],
    {
      cwd: directory,
      env: {
        ...process.env,
        FRICTION_DEV_PORT: String(settings.port),
        FRICTION_DEV_DATA_DIR: settings.dataRoot,
      },
      timeout: 8000,
    },
  );

const anotherSession = (...requests: string[]) =>
  transcript(...requests).replaceAll(sessionId, "7c1f0c7e-5b0a-4c56-9a9d-3f0f6f0f2b11");

// One request, four calls to two servers (one of them failed) and an answer.
async function projectWithCalls() {
  const project = await createProject();
  const calls = await project.importSession(multiServer());
  const plain = await project.importSession(anotherSession("Summarize the week"));
  return { ...project, calls, plain };
}

test("records shows the Records of every Source in the Workspace, each with its citation", async () => {
  const { cli, workspace, calls, plain } = await projectWithCalls();

  const shown = await cli("records");

  expect(shown).toMatch(new RegExp(`^Workspace ${workspace} · 12 Records\n`));
  expect(shown).toContain(`${calls}.R1 · Turn 1`);
  expect(shown).toContain("  User  private task");
  expect(shown).toContain("  Action  harbor / private_lookup (completed)\n");
  expect(shown).toContain(`${plain}.R1 · Turn 1\n  User  Summarize the week`);
  expect(shown).toContain(`${plain}.R2 · Turn 1\n  Agent (final)  Done`);
});

test("--failed keeps the calls that failed, with what was sent and what came back", async () => {
  const { cli, calls } = await projectWithCalls();

  const shown = await cli("records", "--failed");

  expect(shown).toContain("2 Records");
  expect(shown).toMatch(
    new RegExp(
      String.raw`${calls}\.R(\d+) · Turn 1 · \S+\n  Action  harbor / private_plan \(failed\)\n  \{"query":"private args"\}\n\n${calls}\.R\d+ · Turn 1 · \S+\n  Feedback for R\1 \(failed\)\n  .*private reply`,
    ),
  );
  expect(shown).not.toMatch(/github|private_lookup|private task|completed/);
});

test("--tool keeps the calls to that tool", async () => {
  const { cli } = await projectWithCalls();

  const shown = await cli("records", "--tool", "private_issue");

  expect(shown).toContain("2 Records");
  expect(shown).toContain("Action  github / private_issue (completed)");
  expect(shown).not.toContain("harbor");
});

test("--search finds text in any Source, whatever its case", async () => {
  const { cli, calls, plain } = await projectWithCalls();

  const shown = await cli("records", "--search", "SUMMARIZE the");

  expect(shown).toContain("1 Record\n");
  expect(shown).toContain(`${plain}.R1`);
  expect(shown).toContain("  User  Summarize the week");
  expect(shown).not.toContain("Match");
  expect(shown).not.toContain(calls);
});

test("--source keeps the Records of that Source, and filters combine", async () => {
  const { cli, calls, plain } = await projectWithCalls();

  expect(await cli("records", "--source", plain)).not.toContain(calls);
  expect(await cli("records", "--source", plain, "--search", "private")).toMatch(/^No Records/);
  expect(await cli("records", "--source", calls, "--tool", "private_lookup", "--failed")).toMatch(
    /^No Records/,
  );
});

test("a search that matches nothing says so", async () => {
  const { cli, workspace } = await projectWithCalls();

  expect(await cli("records", "--search", "absent")).toBe(
    `No Records match in Workspace ${workspace}.`,
  );
});

test("--workspace searches another Workspace, and a Source outside it is missing", async () => {
  const { cli, calls } = await projectWithCalls();
  const { workspace: other } = await createProject();

  expect(await cli("records", "--workspace", other)).toBe(
    `No Records match in Workspace ${other}.`,
  );
  await expect(cli("records", "--workspace", other, "--source", calls)).rejects.toContain(
    `Source not found in Workspace ${other}.`,
  );
});

test("long content is shortened, with where the text matched and how to open it in full", async () => {
  const { cli, importSession } = await createProject();
  const id = await importSession(transcript(`Start ${"long ".repeat(400)}`));

  const shown = await cli("records", "--search", "Start");

  expect(shown).toContain(`${id}.R1 · Turn 1 · shortened`);
  expect(shown.length).toBeLessThan(1500);
  expect(shown).toContain("  Match  Start long long");
  expect(shown).toMatch(/cli\.ts' --dev sources show <record-ref> --workspace='[\w-]+'$/);
});

test("where the text matched keeps a recorded backslash apart from an escaped character", async () => {
  const { cli, importSession } = await createProject();
  const typed = String.raw`\u001b`;
  await importSession(
    transcript(`Start ${typed} typed, \u001b sent\nnext line ${"long ".repeat(400)}`),
  );

  const shown = await cli("records", "--search", "Start");

  expect(shown).toContain(`  Match  Start \\${typed} typed, ${typed} sent\n    | next line`);
});

test.for([
  [["--tool", " "], "Missing value for --tool."],
  [["--search", "x".repeat(4097)], "Search for at most 4096 characters."],
] as const)(
  "a value the search can't use is explained before asking",
  async ([options, explanation]) => {
    const { cli } = await createProject();

    await expect(cli("records", ...options)).rejects.toContain(explanation);
  },
);

test("what was recorded can't move the cursor", async () => {
  const { cli, importSession } = await createProject();
  await importSession(transcript("Clear\u001b[2J the screen"));

  const shown = await cli("records", "--search", "clear");

  expect(shown).toContain(String.raw`User  Clear\u001b[2J the screen`);
  expect(shown).not.toContain("\u001b");
});

const turns = Array.from({ length: 12 }, (_, index) => `Request ${index + 1}`);

test("a script gets every match, beyond the first page", async () => {
  const { directory, importSession } = await createProject();
  const id = await importSession(transcript(...turns));

  const { stdout: shown } = await fromScript(directory, "records");

  expect(shown).toContain("24 Records");
  expect(shown).toContain(`${id}.R1 `);
  expect(shown).toContain(`${id}.R24 `);
}, 20_000);

test("in a terminal, matches come a screen at a time until the last", async () => {
  const { answering, importSession } = await createProject();
  const id = await importSession(transcript(...turns));
  const prompts: string[] = [];

  const last = await answering((prompt) => {
    prompts.push(prompt);
    return "n";
  }, "records");

  expect(prompts.length).toBeGreaterThan(1);
  expect(prompts[0]).toContain("24 Records");
  expect(prompts[0]).toContain(`${id}.R1 `);
  expect(prompts[0]).not.toContain(`${id}.R24 `);
  expect(prompts[0]).toMatch(/\[n\]ext · \[Enter\] close\n$/);
  expect(last).toContain(`${id}.R24 `);
  const everything = [...prompts, last].join("\n");
  expect(everything.split("24 Records")).toHaveLength(2);
  for (let position = 1; position <= 24; position++)
    expect(everything.split(`${id}.R${position} `)).toHaveLength(2);
});

test("the last page is shown whole when it takes several screens", async () => {
  const { answering, importSession } = await createProject();
  const id = await importSession(transcript(...turns.slice(0, 10)));
  const prompts: string[] = [];

  const last = await answering((prompt) => {
    prompts.push(prompt);
    return "n";
  }, "records");

  expect(prompts).toHaveLength(1);
  expect(prompts[0]).not.toContain(`${id}.R20 `);
  expect(last).toContain(`${id}.R20 `);
});

test("closing on a later page counts the Records of every page before it", async () => {
  const { answering, importSession } = await createProject();
  await importSession(transcript(...turns, ...turns, ...turns));
  const prompts: string[] = [];
  const answers = ["n", "n", "n", "n", ""].values();

  const closed = await answering((prompt) => {
    prompts.push(prompt);
    return String(answers.next().value);
  }, "records");

  const shown = prompts.join("\n").match(/^src_\S+\.R\d+ /gm);
  expect(shown?.length).toBeGreaterThan(40);
  expect(closed).toBe(`Closed after ${shown?.length} of 72 Records.`);
});

test("the last screen says how to open a Record that was shortened pages earlier", async () => {
  const { answering, importSession } = await createProject();
  await importSession(transcript(`Start ${"long ".repeat(400)}`, ...turns));

  const last = await answering(() => "n", "records");

  expect(last).not.toContain("· shortened");
  expect(last).toMatch(/Open a shortened Record in full with\n.* sources show <record-ref> /);
});

test("pressing Enter closes the matches and says how far they got", async () => {
  const { answering, importSession } = await createProject();
  await importSession(transcript(...turns));

  const closed = await answering(() => "", "records");

  expect(closed).toMatch(/^Closed after \d+ of 24 Records\.$/);
});

test("closing early still says how to open a shortened Record that was shown", async () => {
  const { answering, importSession } = await createProject();
  await importSession(transcript(`Start ${"long ".repeat(400)}`, ...turns));

  const closed = await answering(() => "", "records");

  expect(closed).toMatch(
    /^Closed after \d+ of 26 Records\.\n\nOpen a shortened Record in full with\n/,
  );
});

test("linking another Workspace while paging doesn't change where to open a Record", async () => {
  const { answering, cli, importSession, workspace } = await createProject();
  const other = await createProject();
  const session = transcript(`Start ${"long ".repeat(400)}`, ...turns);
  await importSession(session);
  await other.importSession(session);

  const last = await answering(async () => {
    await cli("workspace", "link", other.workspace);
    return "n";
  }, "records");

  expect(last).toContain(` sources show <record-ref> --workspace='${workspace}'`);
});

test("a Source imported while paging stops the review instead of repeating Records", async () => {
  const { answering, importSession, workspace } = await createProject();
  await importSession(transcript(...turns));

  const arriving = [anotherSession("Summarize the week")];

  const review = answering(async () => {
    await Promise.all(arriving.splice(0).map(importSession));
    return "n";
  }, "records");

  await expect(review).rejects.toBe(
    `The Records in Workspace ${workspace} changed while you were reading them. Run the command again.`,
  );
});

test("an agent's MCP grant doesn't allow searching as the developer", async () => {
  const { cli, workspace } = await projectWithCalls();
  await cli("access", "grant", "codex");
  const headers = Schema.decodeUnknownSync(
    Schema.fromJsonString(Schema.Struct({ Authorization: Schema.String })),
  )(await cli("mcp", "headers"));

  const response = await fetch(`http://127.0.0.1:${settings.port}/api/records`, {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify({ action: "find", selection: { name: workspace }, offset: 0 }),
  });

  expect(response.status).toBe(401);
});
