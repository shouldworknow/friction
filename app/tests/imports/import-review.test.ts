import { prepareScanner } from "@friction/ingestion/testing";
import { beforeAll, expect, test, vi } from "vite-plus/test";
import { interruptFirstTurn, openImports, withToolCalls } from "../../testing/import-reviews.ts";
import { transcript } from "../../testing/imports.ts";

let server: Awaited<ReturnType<typeof openImports>>;

beforeAll(async () => {
  await prepareScanner();
  server = await openImports();

  return () => server[Symbol.asyncDispose]();
}, 90_000);

const sixTurns = transcript("First", "Two", "Three", "Four", "Five", "Last");

test("the review starts with the Workspace, the number of new Records and a warning", async () => {
  const project = await server.createProject();
  project.write(sixTurns);

  const { screens } = await project.importInTerminal([""]);

  expect(screens[0]).toContain(project.workspace);
  expect(screens[0]).toMatch(/12 new Records.*redaction/s);
});

test("the review pages through every Record", async () => {
  const project = await server.createProject();
  project.write(sixTurns);

  const { screens } = await project.importInTerminal(["r", "n", ""]);

  expect(screens[1]).toMatch(/First.*Five/s);
  expect(screens[1]).not.toContain("Last");
  expect(screens[2]).toContain("Last");
});

test("pressing Enter cancels without saving", async () => {
  const project = await server.createProject();
  project.write(sixTurns);

  const { output } = await project.importInTerminal([""]);

  expect(output).toContain("Cancelled");
  expect(await project.cli("sources", "list")).toContain("No Sources");
});

test("a Workspace named in the command replaces the one linked to the project", async () => {
  const project = await server.createProject();
  const other = await server.createProject();
  project.write(sixTurns);

  const { output } = await project.importInTerminal(["save"], "--workspace", other.workspace);

  expect(output).toMatch(/Saved 12.*src_/);
  expect(output).toContain(other.workspace);
  expect(await project.cli("sources", "list")).toContain("No Sources");
  expect(await other.cli("sources", "list")).toContain("src_");
});

test("importing again reports the saved Source and the turn still in progress", async () => {
  const project = await server.createProject();
  await project.save("First");
  const unfinished = {
    type: "event_msg",
    payload: { type: "task_started", turn_id: "unfinished" },
  };
  project.write(`${transcript("First")}\n${JSON.stringify(unfinished)}`);

  const { output } = await project.importInTerminal([]);

  expect(output).toContain("Already imported");
  expect(output).toContain("pending 2");
});

test("access granted during the review asks for a new preview", async () => {
  const project = await server.createProject();
  const { confirm } = await project.review(sixTurns);

  await project.cli("access", "grant", "codex");

  await expect(confirm()).rejects.toMatch(/Preview the import again/);
  expect(await project.cli("sources", "list")).toContain("No Sources");
});

test("a changed history is refused with a warning about citations", async () => {
  const project = await server.createProject();
  await project.save("First");
  project.write(transcript("Changed"));

  await expect(project.importInTerminal([])).rejects.toMatch(/citations/);
});

test("a long Record continues on the next screen with its lines and characters intact", async () => {
  const project = await server.createProject();
  project.write(transcript(`First line\nSecond line ${"🐈".repeat(3000)} tail`));

  const { screens } = await project.importInTerminal(["r", "n", ""]);

  expect(screens[1]).toMatch(/First line\n.*Second line/);
  expect(screens[1]).not.toContain("tail");
  expect(screens[2]).toContain("tail");
  expect(screens.join("")).not.toContain("�");
});

test("a tool call is shown with its exact arguments and its Feedback", async () => {
  const project = await server.createProject();
  const call = {
    server: "rail",
    tool: "find",
    arguments: { id: "NUMBER" },
    result: { content: [{ type: "text", text: "Found" }] },
  };
  project.write(withToolCalls(transcript("First"), call).replace('"NUMBER"', "9007199254740993"));

  const { screens } = await project.importInTerminal(["r", ""]);

  expect(screens[0]).toContain("rail");
  expect(screens[1]).toMatch(/rail.*find.*9007199254740993.*Feedback for R2.*Found/s);
});

test("an interrupted turn is reported without showing its text", async () => {
  const project = await server.createProject();
  project.write(interruptFirstTurn(transcript("private-draft", "Second")));

  const { screens } = await project.importInTerminal(["r", ""]);

  expect(screens[0]).toContain("omitted 1");
  expect(screens[1]).toContain("Omitted interrupted turn");
  expect(screens.join("")).not.toContain("private-draft");
});

test("a shortened Record shows its original size", async () => {
  const project = await server.createProject();
  project.write(transcript("x".repeat(4 * 1024 * 1024 + 1)));

  const { screens } = await project.importInTerminal(["r", ""]);

  expect(screens[1]).toContain("4194305 original bytes · TRUNCATED");
});

test("pressing n on the last screen gives the developer ten more minutes", async () => {
  const project = await server.createProject();
  project.write(transcript("Plan the trip"));
  const opened = performance.now();
  using clock = vi.spyOn(performance, "now");
  const answers = ["r", "n", "save"];
  let minute = 0;
  const answerNineMinutesLater = () => {
    minute += 9;
    clock.mockReturnValue(opened + minute * 60_000);
    return answers.splice(0, 1).join("");
  };

  const output = await project.answering(
    answerNineMinutesLater,
    "import",
    "codex",
    project.transcriptPath,
  );

  expect(output).toContain("Saved 2 Records");
});
