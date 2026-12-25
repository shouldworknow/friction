import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prepareScanner } from "@friction/ingestion/testing";
import { afterEach, beforeAll, expect, test, vi } from "vite-plus/test";
import { openImports, withToolCalls } from "../../testing/import-reviews.ts";
import { sessionId, transcript } from "../../testing/imports.ts";

let server: Awaited<ReturnType<typeof openImports>>;

beforeAll(async () => {
  await prepareScanner();
  server = await openImports();

  return () => server[Symbol.asyncDispose]();
}, 90_000);

afterEach(() => vi.unstubAllEnvs());

async function reviewAndSave(...requests: string[]) {
  const project = await server.createProject();
  project.write(transcript(...requests));

  const { screens, output } = await project.importInTerminal(["r", "save"]);

  const [sourceId = ""] = /src_\S+/.exec(output) ?? [];
  return { screens, saved: await project.cli("sources", "show", sourceId) };
}

test("a credential is masked in the review and in the saved Source", async () => {
  const masked = "authentication=[REDACTED] password=[REDACTED]";

  const { screens, saved } = await reviewAndSave("authentication=ref_mock password=auto_mask");

  expect(screens[1]).toContain(masked);
  expect(saved).toContain(masked);
  expect([...screens, saved].join("")).not.toMatch(/ref_mock|auto_mask/);
});

test("an invitation code is masked wherever it's repeated, but a public team ID is kept", async () => {
  const { screens, saved } = await reviewAndSave(
    "The join code is TIDE-6J9X-8RQA.",
    "The public team ID is TEAM-6J9X-8RQA.",
    "Retry with TIDE-6J9X-8RQA.",
  );

  for (const shown of [screens[1], saved]) {
    expect(shown).toContain("The join code is [REDACTED].");
    expect(shown).toContain("The public team ID is TEAM-6J9X-8RQA.");
    expect(shown).toContain("Retry with [REDACTED].");
  }
  expect([...screens, saved].join("")).not.toContain("TIDE-6J9X-8RQA");
});

test.for([
  {
    request: "authentication=ref_mock password=auto_mask",
    reasons: ["Possible credential in context", "Credential in context"],
  },
  { request: "The join code is TIDE-6J9X-8RQA.", reasons: ["Possible invitation code"] },
])("the saved Source says why text was masked in $request", async ({ request, reasons }) => {
  const { saved } = await reviewAndSave(request);

  const notes = saved.split("\n").filter((line) => line.includes("Redaction ("));
  expect(notes.map((note) => note.trim()).toSorted()).toEqual(
    reasons.map((reason) => `Redaction (credential)  ${reason}`).toSorted(),
  );
});

test("a session with masked credentials is recognized when it's imported again", async () => {
  const project = await server.createProject();
  await project.save("authentication=ref_mock password=auto_mask");

  const { output } = await project.importInTerminal([]);

  expect(output).toContain("Already imported");
});

test("a credential is masked in a tool call's argument names and wherever its results repeat it", async () => {
  const project = await server.createProject();
  const call = {
    server: "rail",
    tool: "find",
    arguments: { ref_mock: "example" },
    result: { structuredContent: Array.from({ length: 41 }, () => "ref_mock") },
  };
  project.write(withToolCalls(transcript("authentication=ref_mock"), call));

  const { screens } = await project.importInTerminal(["r", ""]);

  expect(screens[1]).toContain('"[REDACTED]":"example"');
  expect(screens[1]).toContain('"structuredContent":["[REDACTED]","[REDACTED]"');
  expect(screens.join("")).not.toContain("ref_mock");
});

test("terminal control characters in a session don't reach the terminal", async () => {
  const project = await server.createProject();
  project.write(transcript("First\u001b[2J line"));

  const { screens } = await project.importInTerminal(["r", ""]);

  expect(screens[1]).toMatch(/First.*line/);
  expect(screens.join("")).not.toContain("\u001b");
});

test.for(["warning 1", "reveal 2", "save with warnings"])(
  "the review neither offers nor accepts %j as a way around masking",
  async (answer) => {
    const project = await server.createProject();
    project.write(transcript("🧭 ref_mock", "authentication=ref_mock"));

    const { screens, output } = await project.importInTerminal(["r", answer]);

    expect(screens.join("")).not.toMatch(/warning|reveal|ref_mock/i);
    expect(output).toContain("Cancelled");
    expect(await project.cli("sources", "list")).toContain("No Sources");
  },
);

test("a refused import cites the saved Records that expose a credential and says what to do", async () => {
  const project = await server.createProject();
  const history = ["Retry ref_mock", "Again ref_mock"];
  const { sourceId } = await project.save(...history);
  project.write(transcript(...history, "password=ref_mock"));

  const refusal = project.importInTerminal([]);

  await expect(refusal).rejects.toContain(`${sourceId}.R1, ${sourceId}.R3`);
  await expect(refusal).rejects.toMatch(/prior disclosure.*review access.*rotate.*citations/is);
  await expect(refusal).rejects.not.toContain("ref_mock");
});

const mention = "Check part-Z7q-id";
const password = "password=Z7q";

test("a possible disclosure of a short credential warns without blocking new Records", async () => {
  const project = await server.createProject();
  const { sourceId } = await project.save(mention);
  project.write(transcript(mention, password));

  const { screens, output } = await project.importInTerminal(["r", "save"]);

  expect(screens[0]).toContain(`Possible prior disclosure of credentials in ${sourceId}.R1`);
  expect(screens[1]).toContain("password=[REDACTED]");
  expect(screens.join("")).not.toContain("Z7q");
  expect(output).toContain(`Saved 2 Records to ${sourceId}`);
  expect(await project.cli("sources", "show", sourceId)).toContain(mention);
});

test("importing again repeats the warning about a possible disclosure", async () => {
  const project = await server.createProject();
  const { sourceId } = await project.save(mention);
  await project.save(mention, password);

  const { output } = await project.importInTerminal([]);

  expect(output).toContain("Already imported");
  expect(output).toContain(`Possible prior disclosure of credentials in ${sourceId}.R1`);
  expect(output).not.toContain("Z7q");
});

test("pressing n on the last screen of a review keeps the import open", async () => {
  const project = await server.createProject();
  project.write(transcript("Plan the trip"));

  const { screens, output } = await project.importInTerminal(["r", "n", "save"]);

  const [, lastScreen, afterNext] = screens;
  expect(lastScreen).not.toContain("This is the last Record.");
  expect(afterNext).toContain("Plan the trip");
  expect(afterNext).toContain("This is the last Record.");
  expect(output).toContain("Saved 2 Records");
});

test("pressing n before the review starts explains how to start it", async () => {
  const project = await server.createProject();
  project.write(transcript("Plan the trip"));

  const { screens } = await project.importInTerminal(["n", "r", ""]);

  const [introduction, afterNext, firstScreen] = screens;
  expect(introduction).not.toContain("Type r to start the review.");
  expect(afterNext).toContain("Create a Source");
  expect(afterNext).toContain("Type r to start the review.");
  expect(firstScreen).toContain("Plan the trip");
});

async function openCodexHome(name: string) {
  const project = await server.createProject();
  const home = join(project.directory, name);
  mkdirSync(join(home, "sessions"), { recursive: true });
  writeFileSync(
    join(home, "sessions", `rollout-2026-12-22T00-00-00-${sessionId}.jsonl`),
    transcript("Plan the trip"),
  );
  return {
    ...project,
    home,
    importSession: () => project.answering(() => "save", "import", "codex", sessionId),
  };
}

test("a session ID is looked up in the Codex home that a link leads to", async () => {
  const { directory, home, importSession } = await openCodexHome("codex");
  mkdirSync(join(home, "target"));
  symlinkSync(join(home, "target"), join(directory, "link"));
  vi.stubEnv("CODEX_HOME", `${join(directory, "link")}/..`);

  expect(await importSession()).toContain("Saved 2 Records");
});

test("an empty CODEX_HOME means the default Codex home", async () => {
  const { directory, importSession } = await openCodexHome(".codex");
  vi.stubEnv("HOME", directory);
  vi.stubEnv("CODEX_HOME", "");

  expect(await importSession()).toContain("Saved 2 Records");
});
