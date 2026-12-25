import { randomUUID } from "node:crypto";
import { appendFileSync, mkdirSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { execute } from "@friction/cli";
import { prepareScanner } from "@friction/ingestion/testing";
import { Effect } from "effect";
import { afterEach, beforeAll, expect, test, vi } from "vite-plus/test";
import { openImports } from "../../testing/import-reviews.ts";

let server: Awaited<ReturnType<typeof openImports>>;

beforeAll(async () => {
  await prepareScanner();
  server = await openImports();

  return () => server[Symbol.asyncDispose]();
}, 90_000);

afterEach(() => vi.unstubAllEnvs());

type Session = {
  /** Where the agent ran. */
  directory: string;
  requests: string[];
  /** The day of December 2026 on which the session last changed, at noon. */
  day: number;
  id?: string;
  /** Something long that the agent wrote before the first request. */
  preamble?: string;
  /** A request that the agent hasn't answered yet. */
  unanswered?: string;
};

function claudeTranscript({ directory, requests, id = randomUUID(), preamble }: Session) {
  const entries = requests.flatMap((content, turn) => [
    { type: "user", promptId: `prompt-${turn}`, cwd: directory, message: { content } },
    {
      type: "assistant",
      message: {
        id: `answer-${turn}`,
        stop_reason: "end_turn",
        content: [{ type: "text", text: "Done" }],
      },
    },
  ]);
  const queued = { type: "queue-operation", operation: "enqueue", content: preamble };
  return {
    file: `projects/${directory.replaceAll(/[^a-zA-Z0-9]/g, "-")}/${id}.jsonl`,
    contents: [queued, ...entries].map((entry) => JSON.stringify({ sessionId: id, ...entry })),
  };
}

const asked = (text: string, turn: number) => ({
  type: "event_msg",
  payload: {
    type: "item_completed",
    turn_id: `turn-${turn}`,
    item: { type: "UserMessage", content: [{ type: "text", text }] },
  },
});

function codexTranscript(session: Session) {
  const { directory, requests, day, id = randomUUID(), preamble, unanswered } = session;
  const events = requests.flatMap((text, turn) => [
    asked(text, turn),
    {
      type: "event_msg",
      payload: { type: "task_complete", turn_id: `turn-${turn}`, last_agent_message: "Done" },
    },
  ]);
  if (unanswered !== undefined) events.push(asked(unanswered, requests.length));
  const payload = { id, cwd: directory, base_instructions: preamble };
  const header = { type: "session_meta", payload };
  return {
    file: `sessions/2026/12/${day}/rollout-2026-12-${day}T09-00-00-${id}.jsonl`,
    contents: [header, ...events].map((entry) => JSON.stringify(entry)),
  };
}

const agents = {
  claude: { variable: "CLAUDE_CONFIG_DIR", transcript: claudeTranscript, name: "Claude" },
  codex: { variable: "CODEX_HOME", transcript: codexTranscript, name: "Codex" },
};
type Agent = keyof typeof agents;

/** A project whose agent keeps its sessions in a home of its own. */
async function openProject(agent: Agent) {
  const project = await server.createProject();
  const home = join(project.directory, "..", randomUUID());
  mkdirSync(home);
  vi.stubEnv(agents[agent].variable, home);

  function keep(session: Omit<Session, "directory"> & { directory?: string }) {
    const { file, contents } = agents[agent].transcript({
      directory: project.directory,
      ...session,
    });
    const path = join(home, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, contents.join("\n"));
    const changed = new Date(Date.UTC(2026, 11, session.day, 12));
    utimesSync(path, changed, changed);
    return path;
  }

  /** Runs `import <agent>` with no session, answering each prompt in turn. */
  async function choose(...answers: string[]) {
    const screens: string[] = [];
    const remaining = [...answers];
    const output = await project.answering(
      (screen) => {
        screens.push(screen);
        return remaining.shift() ?? "";
      },
      "import",
      agent,
    );
    return { screens, output, listed: screens[0] ?? "" };
  }

  return { ...project, home, keep, choose };
}

test.for(["claude", "codex"] as const)(
  "import %s offers the sessions from this directory, latest first, and reviews the one chosen",
  async (agent) => {
    const { directory, workspace, keep, choose, cli } = await openProject(agent);
    const chosen = randomUUID();
    keep({ day: 20, requests: ["Plan the cycle", "Adjust capacity"], id: chosen });
    keep({ day: 22, requests: ["Summarize the week"] });
    keep({ day: 23, requests: ["Elsewhere"], directory: join(directory, "..", "elsewhere") });

    const { listed, screens, output } = await choose("2", "save");

    expect(listed).toBe(
      [
        `${agents[agent].name} sessions started in ${directory}, latest first`,
        "",
        "  1  2026-12-22T12:00Z  1 turn   Summarize the week",
        "  2  2026-12-20T12:00Z  2 turns  Plan the cycle",
        "",
        `Type a number to review that session for Workspace ${workspace} · [Enter] cancel`,
        "",
      ].join("\n"),
    );
    expect(screens[1]).toContain(chosen);
    expect(output).toContain("Saved 4 Records");
    expect(await cli("sources", "list")).toContain(chosen);
  },
);

test("pressing Enter imports nothing", async () => {
  const { keep, choose, cli } = await openProject("codex");
  keep({ day: 20, requests: ["Plan the cycle"] });

  const { output, screens } = await choose("");

  expect(output).toBe("Cancelled. No Records saved.");
  expect(screens).toHaveLength(1);
  expect(await cli("sources", "list")).not.toContain("src_");
});

test.for(["3", "0", "2x", "one"])(
  "answering %s, which names no session, cancels",
  async (answer) => {
    const { keep, choose } = await openProject("codex");
    keep({ day: 20, requests: ["Plan the cycle"] });
    keep({ day: 21, requests: ["Adjust capacity"] });

    const { output } = await choose(answer);

    expect(output).toBe("Cancelled. No Records saved.");
  },
);

test("a request is masked and cut to one line before it's listed", async () => {
  const { keep, choose } = await openProject("claude");
  keep({ day: 20, requests: [`Log in with password=auto_mask\nthen ${"go on ".repeat(40)}`] });

  const { listed } = await choose("");

  const [row = ""] = listed.split("\n").filter((line) => line.startsWith("  1  "));
  expect(row).toContain("Log in with password=[REDACTED] then go on go on");
  expect(row).toMatch(/…$/);
  expect(row.length).toBeLessThanOrEqual(120);
  expect(listed).not.toContain("auto_mask");
});

test.for(["claude", "codex"] as const)(
  "%s sessions started below this directory are offered, and those beside it aren't",
  async (agent) => {
    const { directory, keep, choose } = await openProject(agent);
    keep({ day: 20, requests: ["In a package"], directory: join(directory, "packages/api") });
    keep({ day: 21, requests: ["In a sibling"], directory: `${directory}-api` });
    keep({ day: 22, requests: ["In a look-alike"], directory: `${directory}.api` });

    const { listed } = await choose("");

    expect(listed).toContain("In a package");
    expect(listed).not.toMatch(/sibling|look-alike/);
  },
);

test.for(["claude", "codex"] as const)(
  "with no %s session from this directory, import says where it looked",
  async (agent) => {
    const { directory, home, keep, choose } = await openProject(agent);
    keep({ day: 20, requests: ["Elsewhere"], directory: join(directory, "..", "elsewhere") });

    await expect(choose()).rejects.toBe(
      `No ${agents[agent].name} sessions that started in ${directory} were found in ${home}. Run import where the agent ran, or give a session ID or path.`,
    );
  },
);

test("an agent home that doesn't exist has no sessions", async () => {
  const { directory, choose } = await openProject("codex");
  vi.stubEnv("CODEX_HOME", join(directory, "missing"));

  await expect(choose()).rejects.toContain("No Codex sessions that started in");
});

test("a session with nothing to import yet is counted, not offered", async () => {
  const { keep, choose } = await openProject("codex");
  keep({ day: 20, requests: ["Plan the cycle"] });
  keep({ day: 21, requests: [] });
  appendFileSync(keep({ day: 19, requests: ["Cut short"] }), "\nnot an event");

  const { listed } = await choose("");

  expect(listed).toContain("  1  2026-12-20T12:00Z  1 turn  Plan the cycle\n");
  expect(listed).toContain("2 other sessions have nothing to import yet or can't be read.");
  expect(listed).not.toContain("  2  ");
});

test("without a terminal there's no one to choose a session", async () => {
  const { keep, cli } = await openProject("codex");
  keep({ day: 20, requests: ["Plan the cycle"] });

  await expect(cli("import", "codex")).rejects.toContain(
    "Import requires an interactive terminal.",
  );
});

test("only the ten latest sessions are offered", async () => {
  const { keep, choose } = await openProject("claude");
  for (let day = 1; day <= 12; day++) keep({ day, requests: [`Request of day ${day}`] });

  const { listed } = await choose("");

  expect(listed).toContain("   1  2026-12-12T12:00Z  1 turn  Request of day 12\n");
  expect(listed).toContain("  10  2026-12-03T12:00Z  1 turn  Request of day 3\n");
  expect(listed).not.toMatch(/Request of day [12]\n/);
  expect(listed).toContain("For an older session, give its session ID or path.");
});

test("ten sessions leave no older one to mention", async () => {
  const { keep, choose } = await openProject("codex");
  for (let day = 1; day <= 10; day++) keep({ day, requests: [`Request of day ${day}`] });

  const { listed } = await choose("");

  expect(listed).toContain("  10  2026-12-01T12:00Z  1 turn  Request of day 1\n");
  expect(listed).not.toContain("older session");
});

test("a turn that the agent hasn't finished isn't counted", async () => {
  const { keep, choose } = await openProject("codex");
  keep({ day: 20, requests: ["Plan the cycle"], unanswered: "Adjust capacity" });

  const { listed } = await choose("");

  expect(listed).toContain("  1  2026-12-20T12:00Z  1 turn  Plan the cycle\n");
});

test.for(["claude", "codex"] as const)(
  "a %s session that opens with something long is still found",
  async (agent) => {
    const { keep, choose } = await openProject(agent);
    keep({ day: 20, requests: ["Describe the screenshot"], preamble: "x".repeat(1_500_000) });

    const { listed } = await choose("");

    expect(listed).toContain("Describe the screenshot");
  },
);

test("a stray file among Claude Code's projects doesn't hide the sessions", async () => {
  const { directory, home, keep, choose } = await openProject("claude");
  keep({ day: 20, requests: ["Plan the cycle"] });
  writeFileSync(join(home, "projects", `${directory.replaceAll(/[^a-zA-Z0-9]/g, "-")}-notes`), "");

  const { listed } = await choose("");

  expect(listed).toContain("Plan the cycle");
});

test("when import stops looking before the list is full, it says older sessions may exist", async () => {
  const { keep, choose } = await openProject("codex");
  keep({ day: 1, requests: ["Older work"] });
  for (let count = 0; count < 29; count++) keep({ day: 2, requests: [] });
  keep({ day: 3, requests: ["Plan the cycle"] });

  const { listed } = await choose("");

  expect(listed).toContain("Plan the cycle\n29 other sessions have nothing to import yet");
  expect(listed).not.toContain("Older work");
  expect(listed).toContain("For an older session, give its session ID or path.");
});

test("when none of the latest sessions can be imported, import says so and stops looking", async () => {
  const { directory, keep, choose } = await openProject("codex");
  keep({ day: 1, requests: ["Plan the cycle"] });
  for (let hour = 0; hour < 30; hour++) keep({ day: 2, requests: [], id: randomUUID() });

  await expect(choose()).rejects.toBe(
    `The latest 30 Codex sessions that started in ${directory} have nothing to import yet or can't be read. Give a session ID or path to import an older one or to see why.`,
  );
});

test("sessions are offered only once the Workspace is known", async () => {
  const { directory, keep } = await openProject("codex");
  const unlinked = join(directory, "unlinked");
  mkdirSync(unlinked);
  keep({ day: 20, requests: ["Plan the cycle"], directory: unlinked });
  const prompts: string[] = [];
  const ask = (prompt: string) => Effect.sync(() => String(prompts.push(prompt)));

  const output = Effect.runPromise(execute(server.settings, unlinked, ["import", "codex"], ask));

  await expect(output).rejects.toContain("No Workspace linked to this project.");
  expect(prompts).toEqual([]);
});
