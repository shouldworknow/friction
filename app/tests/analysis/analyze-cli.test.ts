import { existsSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  answered,
  completed,
  hiddenFromCodex,
  installClaude,
  installCodex,
} from "@friction/analysis/testing";
import { prepareScanner } from "@friction/ingestion/testing";
import { Effect, Schema } from "effect";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vite-plus/test";
import { anotherTranscript, sessionId, transcript } from "../../testing/imports.ts";
import { multiServer } from "../../testing/sessions.ts";
import { openCli } from "../../testing/source-commands.ts";

type Cli = Awaited<ReturnType<typeof openCli>>;
let settings: Cli["settings"];
let createProject: Cli["createProject"];
const path = process.env["PATH"] ?? "";

beforeAll(async () => {
  await prepareScanner();
  const cli = await openCli();
  ({ settings, createProject } = cli);

  return () => cli[Symbol.asyncDispose]();
}, 90_000);

// What analyze says before its result, which goes to the terminal and not into a pipe.
const notices: string[] = [];

beforeEach(() => {
  notices.length = 0;
  vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
    notices.push(String(chunk));
    return true;
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

type Claim = { statement: string; evidence: string[] };
const finding = (title: string, ...whatHappened: Claim[]) => ({
  title,
  summary: "One sentence for a list.",
  whatHappened,
  exceptions: [] as Claim[],
  whyItMatters: "It cost a retry.",
  whatMightHelp: null as string | null,
});

/** A project with two Sources: one with calls to two MCP servers, one with a single request. */
async function projectWithSessions() {
  const project = await createProject();
  const calls = await project.importSession(multiServer());
  const plain = await project.importSession(anotherTranscript("Summarize the week"));
  const analyze = (...args: string[]) =>
    project.cli("analyze", ...args, "--workspace", project.workspace);
  return { ...project, calls, plain, analyze };
}

type CodexReply = NonNullable<Parameters<typeof installCodex>[1]>;

/** Puts a Codex on the PATH, and keeps the tools that Friction itself needs. */
function installedCodex(reply: CodexReply = {}) {
  const dir = mkdtempDisposableSync(join(tmpdir(), "analyze-cli-"));
  const codex = installCodex(dir.path, { events: JSON.stringify(completed), ...reply });
  keepTools();
  return { ...codex, [Symbol.dispose]: () => dir[Symbol.dispose]() };
}

/** An installed analyst replaces the PATH. Put back the tools that Friction itself needs. */
function keepTools() {
  vi.stubEnv("PATH", `${process.env["PATH"] ?? ""}:${path}`);
}

const codexAnswering = (...findings: object[]) =>
  installedCodex({ result: JSON.stringify({ findings }) });

const Session = Schema.Struct({
  args: Schema.Array(Schema.String),
  prompt: Schema.String,
  records: Schema.Record(Schema.String, Schema.Unknown),
  home: Schema.optionalKey(Schema.String),
});
const session = Schema.decodeUnknownSync(Session);

// A Claim about every turn cites dozens of Records, so each Source gets one line.
test("analyze shows each Finding with its Claims and the Records they cite", async () => {
  const { analyze, workspace, calls, plain } = await projectWithSessions();
  using _ = codexAnswering(
    finding(
      "A failed plan gives no reason",
      {
        statement: "The plan call failed once.",
        evidence: [`${calls}.R4`, `${plain}.R1`, `${calls}.R10`, `${calls}.R5`, `${calls}.R4`],
      },
      { statement: "The agent retried it unchanged.", evidence: [`${calls}.R6`] },
    ),
    finding("Summaries need no calls", {
      statement: "The agent answered without a tool.",
      evidence: [`${plain}.R2`],
    }),
  );

  const shown = (await analyze("--codex")).split("\n");

  expect(shown.slice(0, -4)).toEqual([
    `Analysis by Codex CLI · Workspace ${workspace} · 2 Sources · 12 Records`,
    "",
    "1. A failed plan gives no reason",
    "   The plan call failed once.",
    `     ${calls}.R4 R5 R10`,
    `     ${plain}.R1`,
    "   The agent retried it unchanged.",
    `     ${calls}.R6`,
    "",
    "   Why it matters (interpretation)",
    "   It cost a retry.",
    "",
    "2. Summaries need no calls",
    "   The agent answered without a tool.",
    `     ${plain}.R2`,
    "",
    "   Why it matters (interpretation)",
    "   It cost a retry.",
    "",
    "Open the Records that a line cites with",
  ]);
  expect(shown.at(-4)).toMatch(
    /cli\.ts' --dev sources show <source-id>\.R<position> \[R<position>\.\.\.\] --workspace='[\w-]+'$/,
  );
});

test("analyze keeps exceptions, interpretation and advice apart from what happened", async () => {
  const { analyze, calls, plain } = await projectWithSessions();
  using _ = codexAnswering({
    ...finding("A failed plan gives no reason", {
      statement: "The plan call failed once.",
      evidence: [`${calls}.R4`],
    }),
    exceptions: [{ statement: "One agent never planned.", evidence: [`${plain}.R2`] }],
    whatMightHelp: "Say why the plan failed.",
  });

  const shown = await analyze("--codex");

  expect(shown).toContain(
    [
      "   The plan call failed once.",
      `     ${calls}.R4`,
      "",
      "   Exceptions",
      "   One agent never planned.",
      `     ${plain}.R2`,
      "",
      "   Why it matters (interpretation)",
      "   It cost a retry.",
      "",
      "   What might help (suggestion)",
      "   Say why the plan failed.",
      "",
    ].join("\n"),
  );
});

test("a line of citations opens its Records as it is printed", async () => {
  const { analyze, cli, calls } = await projectWithSessions();
  const claim = { statement: "It failed.", evidence: [`${calls}.R10`, `${calls}.R4`] };
  using _ = codexAnswering(finding("A failed plan", claim));
  const cited = `${calls}.R4 R10`;
  expect(await analyze("--codex")).toContain(`\n     ${cited}\n`);

  const opened = await cli("sources", "show", ...cited.split(" "));

  expect(opened.match(/^src_\S+\.R\d+/gm)).toEqual([`${calls}.R4`, `${calls}.R10`]);
});

test("the analyst gets every Record of the Workspace under the ref that cites it", async () => {
  const { analyze, calls, plain } = await projectWithSessions();
  using codex = codexAnswering();

  await analyze("--codex");

  const { records, prompt } = session(codex.invocation());
  expect(Object.keys(records)).toHaveLength(12);
  expect(records[`${plain}.R1`]).toMatchObject({ kind: "request", text: "Summarize the week" });
  expect(records[`${calls}.R3`]).toMatchObject({ kind: "action", server: "github" });
  expect(prompt).toContain("Analyze 2 imported sessions of coding agents");
  expect(prompt).toContain("For each session, compare what the actor told");
  expect(prompt).not.toMatch(/\bRuns?\b/);
  expect(session(codex.verification()).records).toEqual(records);
});

test("without a question, the analyst looks for what helped and what got in the way", async () => {
  const { analyze } = await projectWithSessions();
  using codex = codexAnswering();

  await analyze("--codex");

  expect(session(codex.invocation()).prompt).toContain(
    "Investigation Goal: Find what helped the agents and the people they worked for, and what got in their way.",
  );
});

test("--question becomes the Goal of the Analysis", async () => {
  const { analyze } = await projectWithSessions();
  using codex = codexAnswering();

  await analyze("--codex", "--question", "Why did planning fail?");

  expect(session(codex.invocation()).prompt).toContain(
    "Investigation Goal: Why did planning fail?\n",
  );
  expect(session(codex.verification()).prompt).toContain("Why did planning fail?");
});

test("naming Sources leaves the others out", async () => {
  const { analyze, workspace, calls, plain } = await projectWithSessions();
  using codex = codexAnswering();

  const shown = await analyze("--codex", plain);

  expect(shown).toContain(`Workspace ${workspace} · 1 Source · 2 Records`);
  const { records, prompt } = session(codex.invocation());
  expect(Object.keys(records)).toEqual([`${plain}.R1`, `${plain}.R2`]);
  expect(prompt).toContain("Analyze 1 imported session of a coding agent");
  expect(JSON.stringify(records)).not.toContain(calls);
});

test("an Analysis without Findings says so", async () => {
  const { analyze, workspace } = await projectWithSessions();
  using _ = codexAnswering();

  expect(await analyze("--codex")).toContain(
    [
      `Analysis by Codex CLI · Workspace ${workspace} · 2 Sources · 12 Records`,
      "",
      "The analyst found nothing worth bringing to your attention.",
      "",
    ].join("\n"),
  );
});

test("--claude analyzes with Claude Code", async () => {
  const { analyze, plain } = await projectWithSessions();
  const claim = { statement: "It answered at once.", evidence: [`${plain}.R2`] };
  using claude = installClaude({
    events: [answered({ findings: [finding("Quick answer", claim)] })],
  });
  keepTools();
  vi.stubEnv("CLAUDE_CONFIG_DIR", "relative/claude");

  const shown = await analyze("--claude");

  expect(claude.invocation().home).toBe(resolve("relative/claude"));
  expect(shown).toContain("Analysis by Claude Code · ");
  expect(shown).toContain(`1. Quick answer\n   It answered at once.\n     ${plain}.R2`);
  expect(Object.keys(session(claude.invocation()).records)).toHaveLength(12);
});

test("before the analyst starts, analyze says what leaves the machine and for where", async () => {
  const { analyze, workspace } = await projectWithSessions();
  using codex = codexAnswering();
  const startedBefore: number[] = [];
  vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
    notices.push(String(chunk));
    startedBefore.push(codex.invocations().length);
    return true;
  });

  await analyze("--codex");

  expect(notices).toEqual([
    `Codex CLI will send the 12 masked Records of 2 Sources in Workspace ${workspace} to its provider under your account. An Analysis can take several minutes.\n`,
  ]);
  expect(startedBefore).toEqual([0]);
});

test.each([
  ["the agent home that the terminal chose", "/of/the/terminal"],
  ["the default agent home if the terminal chose none", undefined],
])("the analyst signs in from %s, not from the server's", async (_, home) => {
  const { cliWithHomes, workspace } = await projectWithSessions();
  using codex = codexAnswering();
  vi.stubEnv("CODEX_HOME", "/of/the/server");

  await cliWithHomes({ CODEX_HOME: home }, "analyze", "--codex", "--workspace", workspace);

  expect(session(codex.invocation()).home).toBe(home);
});

test("an agent home that can't be found stops analyze before anything is sent", async () => {
  const { cliWithHomes, workspace } = await projectWithSessions();
  using codex = codexAnswering();
  const homes = { CODEX_HOME: `${tmpdir()}/missing/../codex` };

  await expect(cliWithHomes(homes, "analyze", "--codex", "--workspace", workspace)).rejects.toBe(
    "Cannot resolve CODEX_HOME. Check the directory and permissions.",
  );
  expect(codex.invocations()).toEqual([]);
});

test("what the analyst wrote can't move the cursor", async () => {
  const { analyze, plain } = await projectWithSessions();
  const claim = { statement: "Clear\u001b[2J the\nscreen", evidence: [`${plain}.R1`] };
  using _ = codexAnswering({
    ...finding("Bell\u0007", claim),
    exceptions: [claim],
    whyItMatters: "Why\u001b[2J",
    whatMightHelp: "Help\u001b[2J",
  });

  const shown = await analyze("--codex");

  expect(shown).toContain(`${String.raw`1. Bell\u0007`}\n`);
  expect(shown).toContain(`${String.raw`   Clear\u001b[2J the`}\n   screen\n`);
  expect(shown).not.toContain("\u001b");
  expect(shown).not.toContain("\u0007");
});

test("a Workspace without Sources has nothing to analyze, and no analyst starts", async () => {
  const { cli, workspace } = await createProject();
  using codex = codexAnswering();

  await expect(cli("analyze", "--codex", "--workspace", workspace)).rejects.toMatch(
    new RegExp(
      `^No Sources in Workspace ${workspace}\\. Import a session first\n .* import <codex\\|claude> `,
    ),
  );
  expect(codex.invocations()).toEqual([]);
  expect(notices).toEqual([]);
});

const otherSession = (index: number, ...requests: string[]) =>
  transcript(...requests).replaceAll(
    sessionId,
    `5d0a7f0e-1c1b-4f6e-8a44-${String(index).padStart(12, "0")}`,
  );

const longSession = () =>
  otherSession(0, ...Array.from({ length: 12 }, () => "plan the cycle ".repeat(6000)));

/** The characters that sources list shows for a Source, as it prints them. */
async function listedSize(cli: (...args: string[]) => Promise<string>, id: string) {
  const listed = await cli("sources", "list");
  return new RegExp(`^Source ${id} · \\d+ Records · ([\\d,]+) characters$`, "m").exec(listed)?.[1];
}

test("more Records than one Analysis can examine are refused before any analyst starts", async () => {
  const { analyze, importSession, plain } = await projectWithSessions();
  const long = await importSession(longSession());
  using codex = codexAnswering();

  await expect(analyze("--codex")).rejects.toMatch(
    /^These Sources hold [\d,]+ characters of Records, and one Analysis can examine 1,000,000\.\n/,
  );
  await expect(analyze("--codex", long)).rejects.toMatch(
    /^This Source holds 1,\d{3},\d{3} characters of Records\. One Analysis can examine 1,000,000, and Friction can't analyze part of a Source yet\.$/,
  );
  expect(codex.invocations()).toEqual([]);
  expect(await analyze("--codex", plain)).toContain("1 Source · 2 Records");
});

test("a refusal lists the Sources by size, as sources list shows them, so that fewer can be named", async () => {
  const { analyze, cli, importSession, plain, calls } = await projectWithSessions();
  const long = await importSession(longSession());
  const sizes = await Promise.all([long, calls, plain].map((id) => listedSize(cli, id)));
  using _ = codexAnswering();

  const refused = (await analyze("--codex", plain, calls, long).catch(String)).split("\n");

  expect(sizes.map((size) => size?.length)).toEqual([9, 5, 3]);
  expect(refused.slice(1, -1)).toEqual([
    `  ${long}  ${sizes[0]} characters`,
    `  ${calls}      ${sizes[1]} characters`,
    `  ${plain}        ${sizes[2]} characters`,
    "Name fewer of them",
  ]);
  expect(refused.at(-1)).toMatch(/cli\.ts' --dev analyze --codex <source-id>\.\.\.$/);
});

test("a refusal lists only the largest Sources of many", async () => {
  const { analyze, importSession } = await projectWithSessions();
  const long = await importSession(longSession());
  for (let index = 1; index <= 9; index++) await importSession(otherSession(index, "Hello"));
  using _ = codexAnswering();

  const refused = (await analyze("--codex").catch(String)).split("\n");

  expect(refused[1]).toContain(long);
  expect(refused.filter((line) => line.startsWith("  src_"))).toHaveLength(10);
  expect(refused.slice(11, 13)).toEqual(["  and 2 smaller Sources", "Name fewer of them"]);
});

test("a Source from another Workspace is missing, and no analyst starts", async () => {
  const { analyze, workspace } = await projectWithSessions();
  const other = await projectWithSessions();
  using codex = codexAnswering();

  await expect(analyze("--codex", other.plain)).rejects.toContain(
    `Source not found in Workspace ${workspace}.`,
  );
  expect(codex.invocations()).toEqual([]);
});

// The data directory holds the developer credential and every Workspace's Records. The database
// lets in whoever reaches its socket.
test("the analyst can't read Friction's own data or reach its database", async () => {
  const { analyze } = await projectWithSessions();
  using codex = installedCodex();

  await analyze("--codex");

  const hidden = hiddenFromCodex(session(codex.invocation()).args);
  expect(hidden).toContain(settings.dataRoot);
  expect(hidden).toContainEqual(expect.stringMatching(/^\/tmp\/friction-pg-/));
});

test("a Codex CLI too old to keep away from other files is refused, with what to do", async () => {
  const { analyze } = await projectWithSessions();
  using codex = installedCodex({ version: "codex-cli 0.132.0" });

  await expect(analyze("--codex")).rejects.toBe(
    "Codex CLI is older than 0.133.0, the first version Friction can keep away from your other files. Update it, or choose the other analyst.",
  );
  expect(codex.invocations()).toEqual([]);
});

test("an analyst that isn't installed is named, with what to do", async () => {
  const { analyze } = await projectWithSessions();
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyze-cli-"));
  vi.stubEnv("PATH", dir.path);

  await expect(analyze("--codex")).rejects.toBe(
    "Codex CLI isn't installed where Friction's server runs. Install it and sign in, or choose the other analyst.",
  );
});

test("when the analyst fails, analyze says how, without its diagnostics", async () => {
  const { analyze } = await projectWithSessions();
  using _ = installedCodex({ exitCode: 2, diagnostic: "private diagnostic" });

  await expect(analyze("--codex")).rejects.toBe(
    "Codex analysis failed (exit 2). Run codex on its own to check that it works and is signed in, then run the Analysis again.",
  );
});

test.for([
  {
    how: "answers in the wrong form",
    reply: { result: "private answer" },
    says: "Codex analysis failed (invalid output).",
  },
  {
    how: "writes too much",
    reply: { diagnosticBytes: 16 * 1024 * 1024 + 1 },
    says: "Codex analysis exceeded the output limit.",
  },
])("when the analyst $how, analyze says so", async ({ reply, says }) => {
  const { analyze } = await projectWithSessions();
  using _ = installedCodex(reply);

  await expect(analyze("--codex")).rejects.toBe(
    `${says} Run codex on its own to check that it works and is signed in, then run the Analysis again.`,
  );
});

test("an analyst that the system can't run is said to have failed, with the reason", async () => {
  const { analyze } = await projectWithSessions();
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyze-cli-"));
  writeFileSync(join(dir.path, "codex"), "#!/bin/sh\n", { mode: 0o600 });
  vi.stubEnv("PATH", dir.path);

  await expect(analyze("--codex")).rejects.toBe(
    "Codex analysis failed (exit EACCES). Run codex on its own to check that it works and is signed in, then run the Analysis again.",
  );
});

test("when Claude Code fails, analyze also says what its sandbox needs", async () => {
  const { analyze } = await projectWithSessions();
  using _ = installClaude({ events: [], exitCode: 2 });
  keepTools();

  await expect(analyze("--claude")).rejects.toBe(
    "Claude Code analysis failed (exit 2). Run claude on its own to check that it works and is signed in. On Linux its sandbox also needs bubblewrap and socat, then run the Analysis again.",
  );
});

// Friction asks a Codex for its version before each session. Answering lets the session start.
const answeringVersion = '[ "$1" = --version ] && echo codex-cli 0.180.0 && exit\n';

// The system ends a process that uses too much memory this way. More time wouldn't have helped.
test("an analyst that something else ends isn't said to have run out of time", async () => {
  const { analyze } = await projectWithSessions();
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyze-cli-"));
  writeFileSync(join(dir.path, "codex"), `#!/bin/sh\n${answeringVersion}kill -9 $$\n`, {
    mode: 0o700,
  });
  vi.stubEnv("PATH", `${dir.path}:${path}`);

  await expect(analyze("--codex")).rejects.toBe(
    "Something outside Friction ended Codex CLI before it finished, as the system does when memory runs out. Run the Analysis again, and name fewer Sources if it happens again.",
  );
});

test("an analyst that reaches its time limit is stopped, with what to change", async () => {
  const { analyze, cli } = await projectWithSessions();
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyze-cli-"));
  const started = join(dir.path, "started");
  writeFileSync(
    join(dir.path, "codex"),
    `#!/bin/sh\n${answeringVersion}: > "${started}"\nwhile :; do sleep 0.05; done\n`,
    { mode: 0o700 },
  );
  vi.stubEnv("PATH", `${dir.path}:${path}`);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

  const refused = analyze("--codex");
  await vi.waitFor(() => expect(existsSync(started)).toBe(true), 5000);
  vi.advanceTimersByTime(6 * 60_000);

  await expect(refused).rejects.toBe(
    "Codex CLI didn't finish within the 6 minutes that each of its two sessions gets, so Friction stopped it. Name fewer Sources or ask a narrower question.",
  );
  vi.useRealTimers();
  expect(await cli("investigations", "list")).toMatch(/^Investigation inv_\S+ · ran out of time$/m);
});

test("an Analysis that cites a Record outside what it was given is refused", async () => {
  const { analyze } = await projectWithSessions();
  const other = await projectWithSessions();
  const claim = { statement: "private statement", evidence: [`${other.plain}.R1`] };
  using _ = codexAnswering(finding("Elsewhere", claim));

  const refused = analyze("--codex");

  await expect(refused).rejects.toBe(
    "Codex CLI returned an Analysis that Friction can't accept: it cites a Record it wasn't given, or doesn't have the expected form. Run the Analysis again.",
  );
});

test("an agent's MCP grant doesn't allow an Analysis", async () => {
  const { cli, workspace } = await projectWithSessions();
  await cli("access", "grant", "codex", "--workspace", workspace);
  const headers = Schema.decodeUnknownSync(
    Schema.fromJsonString(Schema.Struct({ Authorization: Schema.String })),
  )(await cli("mcp", "headers", "--workspace", workspace));
  using codex = codexAnswering();

  const response = await fetch(`http://127.0.0.1:${settings.port}/api/analyses`, {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify({
      action: "analyze",
      selection: { type: "name", name: workspace },
      analyst: "codex",
    }),
  });

  expect(response.status).toBe(401);
  expect(codex.invocations()).toEqual([]);
});

// Leaving the CLI closes its request. The analyst must not keep spending the developer's allowance.
test("an Analysis that nobody waits for any more stops its analyst", async () => {
  const { workspace } = await projectWithSessions();
  using dir = mkdtempDisposableSync(join(tmpdir(), "analyze-cli-"));
  const started = join(dir.path, "started");
  const stopped = join(dir.path, "stopped");
  writeFileSync(
    join(dir.path, "codex"),
    `#!/bin/sh\ntrap ': > "${stopped}"; exit 0' TERM\n: > "${started}"\nwhile :; do sleep 0.05; done\n`,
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
  leaving.abort();

  await expect(waiting).rejects.toThrow(/abort/i);
  await vi.waitFor(() => expect(existsSync(stopped)).toBe(true), 5000);
});
