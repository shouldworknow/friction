import { type Browser, chromium, type Page } from "playwright";
import { assert, beforeAll, expect, test, vi } from "vite-plus/test";
import type { ComparisonSummary, Investigation, WebData, Workspace } from "./contract.ts";
import { pagesFromSource } from "./pages.ts";
import {
  comparison,
  improvement,
  investigation,
  moments,
  review,
  sampleData,
  servePages,
  session,
  source,
  untilReady,
} from "./testing.ts";

let browser: Browser;

beforeAll(async () => {
  browser = await chromium.launch();
  return () => browser.close();
});

interface Options {
  path?: string;
  pages?: Parameters<typeof servePages>[1];
  timeout?: number;
  viewport?: { width: number; height: number };
}

/** Opens the pages over this data, as `friction open` would. */
async function open(
  overrides: Partial<WebData> = {},
  { path = "", pages, timeout = 15_000, viewport }: Options = {},
) {
  await using setup = new AsyncDisposableStack();
  const server = setup.use(await servePages(sampleData(overrides), pages));
  const context = setup.adopt(await browser.newContext(viewport && { viewport }), (opened) =>
    opened.close(),
  );
  const page = await context.newPage();
  page.setDefaultTimeout(timeout);
  await page.goto(server.link());
  await page.waitForURL((url) => url.pathname !== "/open");
  await page.waitForLoadState();
  if (path) await page.goto(new URL(path, page.url()).href);
  await untilReady(page);
  const opened = setup.move();
  return { page, [Symbol.asyncDispose]: () => opened.disposeAsync() };
}

const couldNotSave = { problem: "Friction couldn’t save it to Acme." };

/** Answers with each in turn. */
const inTurn =
  <Answer>(answers: Answer[]) =>
  async () => {
    const answer = answers.shift();
    assert(answer !== undefined);
    return answer;
  };

const sources = "/workspaces/Acme/sources";
const choose = `${sources}/import`;
const lines = (page: Page, list = "What happened") =>
  page.getByRole("list", { name: list }).getByRole("listitem");

test("a source shows what happened, with its first failed call open", async () => {
  await using opened = await open();
  const { page } = opened;

  await page.getByRole("link", { name: "Fix the test." }).click();
  await page.getByText("Content of 4").waitFor();

  expect(await lines(page).allInnerTexts()).toHaveLength(moments.length);
  expect(await lines(page).nth(2).innerText()).toMatch(
    /search_issues\s+Failed\s+Unknown field “state”\.\s+\+1:05/,
  );
  expect(await page.getByRole("complementary", { name: "Record" }).innerText()).toContain(
    "Content of 3",
  );
  expect(await page.title()).toBe("Fix the test. | Friction");
  const name = page.getByRole("heading", { level: 1, name: "Fix the test." });
  expect(await name.evaluate((heading) => heading.matches(":focus"))).toBe(true);
}, 30_000);

test("a link leads to the same record and filter", async () => {
  await using opened = await open({}, { path: `${sources}/fixed` });
  const { page } = opened;

  await page.getByRole("button", { name: "Filter" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Failed" }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Next record" }).click();
  await page.getByText("Content of 9").waitFor();
  await page.reload();
  await page.getByText("Content of 9").waitFor();

  // The requests stay, to say what each failed call was for.
  expect(await lines(page).allInnerTexts()).toHaveLength(4);
}, 30_000);

const investigations = "/workspaces/Acme/investigations";
/** The row of a Source to choose, all of which its label covers. */
const choiceOf = (page: Page, name: string) =>
  page.locator("label", { has: page.getByRole("checkbox", { name: `Choose ${name}` }) });
const evidence = (page: Page) => page.getByRole("complementary", { name: "Evidence" });

test("a finding leads from its investigation to the records it cites", async () => {
  await using opened = await open({}, { path: investigations });
  const { page } = opened;

  await page.getByRole("link", { name: "Do agents look first?" }).click();
  await page.getByRole("link", { name: "Agents guess the names of fields" }).click();
  await evidence(page).getByText("Content of 4").waitFor();

  expect(await page.title()).toBe("Agents guess the names of fields | Friction");
  expect(await page.getByRole("main").innerText()).toMatch(
    /Two agents guessed a field \(S1 R3, R4\) \(S2 R6\)\..*Exception\s+One looked first \(S3 R5\)\./s,
  );
  expect(await page.getByRole("row", { name: /^S3/ }).innerText()).toMatch(/Close it.*Exception/s);
  const from = evidence(page).getByRole("link", { name: "Fix the test." });
  expect(await from.getAttribute("href")).toBe(`${sources}/fixed?record=3`);
}, 30_000);

test("a person steps through the evidence, past a source that's gone", async () => {
  await using opened = await open({}, { path: `${investigations}/looked/findings/1` });
  const { page } = opened;
  const next = page.getByRole("button", { name: "Next evidence" });
  await evidence(page).getByText("Content of 4").waitFor();

  await next.click();
  await evidence(page).getByText("Removed with its source.").waitFor();
  await page.getByText("One of the three cited sources was removed").waitFor();
  await page.getByText("What this finding says about S2 can’t be checked any more.").waitFor();
  const gone = page.getByRole("img", { name: "Source 2, record 6, removed" });
  expect(await gone.getAttribute("aria-current")).toBe("true");
  expect(await page.getByRole("link", { name: /^S2/ }).count()).toBe(0);
  await next.click();
  await evidence(page).getByText("S3 R5").waitFor();

  expect(await next.isDisabled()).toBe(true);
  expect(new URL(page.url()).search).toBe("?source=3&record=5");
  await page.getByRole("link", { name: /^S1 R3/ }).click();
  await evidence(page).getByText("Content of 3").waitFor();
}, 30_000);

test("evidence chosen in a narrow window comes into view", async () => {
  await using opened = await open(
    {},
    { path: `${investigations}/looked/findings/1`, viewport: { width: 390, height: 500 } },
  );
  const { page } = opened;
  const record = evidence(page).getByText("S3 R5");

  await page.getByRole("link", { name: /^Source 3, record 5|^S3 R5/ }).click();
  await record.waitFor();

  const box = await record.boundingBox();
  expect(box?.y).toBeLessThan(480);

  await page.getByRole("heading", { name: "What happened" }).scrollIntoViewIfNeeded();
  await page.getByRole("link", { name: /^Source 3, record 5|^S3 R5/ }).click();
  await vi.waitFor(async () => expect((await record.boundingBox())?.y).toBeLessThan(480));
  expect(await page.getByText("Agents guess the names of fields").count()).toBe(2);
}, 30_000);

test("an open page says that Friction stopped answering while it waits", async () => {
  const underWay = investigation({ progress: "underWay", findings: [] });
  await using opened = await open(
    { investigation: inTurn([underWay, underWay]) },
    { path: `${investigations}/looked` },
  );

  await opened.page.getByText("Friction doesn’t answer").waitFor({ timeout: 25_000 });

  expect(await opened.page.getByText("No findings yet").count()).toBe(1);
}, 30_000);

test("a person asks a question about the sources they choose", async () => {
  const asked: unknown[] = [];
  const answer = inTurn([{ problem: "Choose fewer." }, { id: "looked" }]);
  const both = [source, { ...source, id: "closed", title: "Close it.", records: 1000 }];
  await using opened = await open(
    {
      sources: async () => both,
      startInvestigation: async (_workspace, given) => {
        asked.push(given);
        return answer();
      },
    },
    { path: investigations },
  );
  const { page } = opened;

  await page.getByRole("button", { name: "New investigation" }).click();
  await page.getByText("2 of 2 chosen").waitFor();
  await page.getByText("Sends 1,012 masked records to Anthropic under your account.").waitFor();
  await choiceOf(page, "Fix the test.").click();
  await page.getByRole("combobox", { name: "Analyze with" }).click();
  await page.getByRole("option", { name: "Codex" }).click();
  await page.getByText("Sends 1,000 masked records to OpenAI under your account.").waitFor();
  await page.getByRole("textbox", { name: "What do you want to know?" }).fill("Do they look?");
  await page
    .getByText("Sends your question and 1,000 masked records to OpenAI under your account.")
    .waitFor();
  await page.getByRole("button", { name: "Investigate" }).click();
  await page.getByText("Choose fewer.").waitFor();
  await page.getByRole("textbox", { name: "What do you want to know?" }).fill(" ");
  await page.getByRole("button", { name: "Investigate" }).click();
  await page.getByRole("link", { name: "Agents guess the names of fields" }).waitFor();

  expect(asked).toEqual([
    { question: "Do they look?", sources: ["closed"], analyst: "codex" },
    { question: null, sources: ["closed"], analyst: "codex" },
  ]);
}, 30_000);

test("a search chooses among the sources it finds, and keeps the others", async () => {
  const both = [source, { ...source, id: "closed", title: "Close it." }];
  await using opened = await open({ sources: async () => both }, { path: `${investigations}/new` });
  const { page } = opened;

  await page.getByRole("searchbox", { name: "Search sources" }).fill("close");
  await page.getByRole("checkbox", { name: "Choose all sources found" }).click();
  await page.getByText("1 of 2 chosen").waitFor();
  await page.getByRole("searchbox", { name: "Search sources" }).fill("nothing");
  await page.getByText("No source matches “nothing”").waitFor();
  await page.getByRole("searchbox", { name: "Search sources" }).fill("");
  await choiceOf(page, "Fix the test.").click();

  await page.getByText("Choose at least one source.").waitFor();
  expect(await page.getByRole("button", { name: "Investigate" }).isDisabled()).toBe(true);
}, 30_000);

test("an investigation that ran out of time can be changed and asked again", async () => {
  const over = investigation({ progress: "timedOut", findings: [], analyst: "codex" });
  await using opened = await open(
    { investigation: async () => over },
    { path: `${investigations}/looked` },
  );
  const { page } = opened;

  await page.getByRole("button", { name: "Choose fewer sources" }).click();
  await page.getByText("1 of 1 chosen").waitFor();

  const question = page.getByRole("textbox", { name: "What do you want to know?" });
  expect(await question.inputValue()).toBe("Do agents look first?");
  expect(await page.getByRole("combobox", { name: "Analyze with" }).innerText()).toBe("Codex");
}, 30_000);

test("a person can stop an analysis on this machine while it's offline", async () => {
  let current = investigation({ progress: "underWay", findings: [] });
  await using opened = await open(
    {
      investigation: async () => current,
      stopInvestigation: async () => {
        current = investigation({ progress: "cancelled", findings: [] });
      },
    },
    { path: `${investigations}/looked` },
  );
  const { page } = opened;

  // What a browser tells a page as the network goes, which leaves this machine in reach.
  await page.evaluate(() => globalThis.dispatchEvent(new Event("offline")));
  await page.getByRole("button", { name: "Stop" }).click();

  await page.getByText("This analysis was stopped").first().waitFor();
  expect(await page.getByText("Stopping…").count()).toBe(0);
}, 30_000);

test("an investigation that started leaves a person who left the form where they are", async () => {
  const started = Promise.withResolvers<{ id: string }>();
  const loaded = vi.fn<WebData["investigations"]>(async () => []);
  await using opened = await open(
    { startInvestigation: () => started.promise, investigations: loaded },
    { path: `${investigations}/new` },
  );
  const { page } = opened;

  await page.getByRole("button", { name: "Investigate" }).click();
  await page.getByRole("link", { name: "Investigations" }).first().click();
  await page.waitForURL((url) => url.pathname === investigations);
  await page.getByText("No investigations yet").waitFor();
  const loadedBefore = loaded.mock.calls.length;
  started.resolve({ id: "looked" });

  await expect.poll(() => loaded.mock.calls.length).toBeGreaterThan(loadedBefore);
  await page.waitForTimeout(300);
  expect(new URL(page.url()).pathname).toBe(investigations);
}, 30_000);

test("a new investigation doesn't keep what an earlier one asked", async () => {
  await using opened = await open(
    { investigation: async () => investigation({ progress: "failed", findings: [] }) },
    { path: `${investigations}/new?from=looked` },
  );
  const { page } = opened;
  const question = page.getByRole("textbox", { name: "What do you want to know?" });
  expect(await question.inputValue()).toBe("Do agents look first?");

  await page.keyboard.press("ControlOrMeta+k");
  await page.getByRole("option", { name: "New investigation" }).click();
  await page.waitForURL((url) => url.search === "");

  await expect.poll(() => question.inputValue()).toBe("");
}, 30_000);

test("a person follows an analysis and stops it", async () => {
  const underWay = investigation({
    progress: "underWay",
    findings: [],
    underWay: { lookingSeconds: 245, checkingSeconds: 70 },
  });
  const cancelled = investigation({ progress: "cancelled", findings: [] });
  const outcomes = [
    { refused: { problem: "Not now." }, next: underWay },
    { refused: undefined, next: cancelled },
  ];
  let current = underWay;
  await using opened = await open(
    {
      investigation: async () => current,
      stopInvestigation: async () => {
        const outcome = outcomes.shift();
        assert(outcome);
        current = outcome.next;
        return outcome.refused;
      },
    },
    { path: `${investigations}/looked` },
  );
  const { page } = opened;

  await page.getByText("Looked for findings in 4 minutes").waitFor();
  await page.getByText("Checking claims for 1 minute").waitFor();
  await page.getByRole("button", { name: "Stop" }).click();
  await page.getByText("Not now.").waitFor();
  await page.getByRole("button", { name: "Stop" }).click();
  await page.getByText("This analysis was stopped").first().waitFor();

  expect(await page.getByRole("button", { name: "Stop" }).count()).toBe(0);
  expect(await page.locator(":focus").innerText()).toBe("Do agents look first?");
}, 30_000);

test("a person deletes an investigation, after a failure to", async () => {
  const deleted: string[] = [];
  const problems = [{ problem: "It’s still under way." }];
  await using opened = await open(
    {
      deleteInvestigation: async (_workspace, id) => {
        deleted.push(id);
        return problems.shift();
      },
      investigation: async () => [investigation()][Math.max(0, deleted.length - 1)],
    },
    { path: `${investigations}/looked` },
  );
  const { page } = opened;

  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Delete investigation" }).click();
  await page.getByText("Its finding goes with it.").waitFor();
  expect(deleted).toEqual([]);
  await page.getByRole("button", { name: "Delete investigation" }).click();
  await page.getByText("It’s still under way.").waitFor();
  await page.getByRole("button", { name: "Delete investigation" }).click();
  await page.getByText("Investigation deleted").waitFor();

  expect(new URL(page.url()).pathname).toBe(investigations);
  expect(deleted).toEqual(["looked", "looked"]);
  expect(await page.locator(":focus").innerText()).toBe("Investigations");

  await page.goBack();
  await page.getByText("This page isn’t here").waitFor();
}, 30_000);

test("a page of an investigation under way shows its findings once there are any", async () => {
  const underWay = investigation({ progress: "underWay", findings: [] });
  await using opened = await open(
    { investigation: inTurn([underWay, underWay, investigation(), investigation()]) },
    { path: `${investigations}/looked` },
  );
  const { page } = opened;

  await page.getByText("No findings yet").waitFor();
  expect(await page.getByRole("button", { name: "More actions" }).count()).toBe(0);
  await page.getByRole("link", { name: "Agents guess the names of fields" }).waitFor();
}, 30_000);

const oneOf = (saved: Investigation[]) => async (_workspace: string, id: string) =>
  saved.find((one) => one.id === id);
const compared = `${investigations}/compared`;
const tab = (page: Page, name: string | RegExp) => page.getByRole("tab", { name });
const heading = (page: Page, name: string) => page.getByRole("heading", { name });

const on = (day: number) => `2026-12-${day}T09:00:00.000Z`;
/** A Finding's Workspace after a session from after the change, and two that say nothing of it. */
const sinceTheFinding = async () => [
  { ...source, id: "next", title: "Find it again.", startedAt: on(27) },
  { ...source, id: "elsewhere", title: "Sort the list.", servers: ["shop"], startedAt: on(28) },
  { ...source, id: "earlier", title: "Before all that.", startedAt: on(20) },
  source,
];

test("a person checks a change from its finding", async () => {
  const tried: unknown[] = [];
  const answer = inTurn([{ problem: "Not now." }, { id: "compared" }]);
  await using opened = await open(
    {
      sources: sinceTheFinding,
      startComparison: async (_workspace, given) => {
        tried.push(given);
        return answer();
      },
    },
    { path: `${investigations}/looked/findings/1` },
  );
  const { page } = opened;

  await page.getByRole("button", { name: "Check a change" }).click();
  // Another server's session can't show what the change did, and an earlier one isn't offered.
  await page.getByText("1 of 2 chosen").waitFor();
  expect(await page.getByText("Before all that.").count()).toBe(0);
  await page.getByText("The 2 left of the 3 that the investigation examined").waitFor();
  await page.getByText("Say what you changed.").waitFor();
  expect(await page.getByRole("button", { name: "Compare" }).isDisabled()).toBe(true);

  await page.getByRole("textbox", { name: "What did you change?" }).fill("The error names it.");
  // 12 and 10 Records examined before, and 12 later ones.
  await page
    .getByText(
      "Sends the finding, what you changed and 34 masked records to Anthropic under your account.",
    )
    .waitFor();
  await page.getByRole("button", { name: "Compare" }).click();
  await page.getByText("Not now.").waitFor();
  await page.getByRole("button", { name: "Compare" }).click();
  await heading(page, "Fewer agents guess a field").waitFor();

  const given = { investigation: "looked", finding: 1, change: "The error names it." };
  const once = { ...given, after: ["next"], analyst: "claude" };
  expect(tried).toEqual([once, once]);
}, 30_000);

test("without a later source, a change can't be checked yet", async () => {
  await using opened = await open(
    { sources: async () => [source] },
    { path: `${investigations}/looked/findings/1/check` },
  );

  await opened.page.getByText("No sources from after the change yet").waitFor();
  await opened.page.getByRole("button", { name: "Import a session" }).click();

  await expect.poll(() => new URL(opened.page.url()).pathname).toBe(choose);
}, 30_000);

test("a comparison opens on what the change did to the finding, beside its evidence", async () => {
  await using opened = await open({}, { path: compared });
  const { page } = opened;
  await evidence(page).getByText("Content of 4").waitFor();

  expect(await page.getByRole("tab").allInnerTexts()).toEqual([
    expect.stringMatching(/^Improvements\s+1/),
    expect.stringMatching(/^Regressions\s+1/),
    "Sources",
  ]);
  expect(await page.getByRole("tabpanel").innerText()).toMatch(
    /Fewer agents guess a field\s+2 of 2 before[\s,]+1 of 2 after\s+One used the field that the error named \(S4 R3, R4\)\.\s+Friction’s interpretation\s+Was it the change\?\s+Probably\. It repeated the name \(S4 R9\)\./,
  );
  const trail = page.getByRole("navigation", { name: "Breadcrumb" });
  const findingLink = trail.getByRole("link", { name: "Agents guess the names of fields" });
  expect(await findingLink.getAttribute("href")).toBe(`${investigations}/looked/findings/1`);
  expect(await page.title()).toBe("The error names the field. | Friction");
}, 30_000);

test("a person moves between what a change improved, what it made worse and its sources", async () => {
  await using opened = await open({}, { path: compared });
  const { page } = opened;

  await tab(page, /^Regressions/).click();
  await evidence(page).getByText("Content of 5").waitFor();
  await page.getByRole("button", { name: "Next evidence" }).click();
  await evidence(page).getByText("Content of 9").waitFor();
  await page.reload();
  await heading(page, "More agents skip the search").waitFor();
  await evidence(page).getByText("Content of 9").waitFor();
  await tab(page, "Sources").click();

  await page.getByRole("table", { name: "3 from after the change" }).waitFor();
  expect(await evidence(page).count()).toBe(0);
  const row = (name: RegExp) => page.getByRole("row", { name });
  expect(await row(/^S4/).innerText()).toMatch(/Find it again\..*Used the named field/s);
  expect(await row(/^S6/).innerText()).toMatch(/Close the rest\..*Didn’t come up/s);
  expect(await row(/^S2/).innerText()).toMatch(/Removed source.*Guessed once/s);
}, 30_000);

test("a comparison without a regression says so", async () => {
  await using opened = await open(
    { investigation: async () => comparison([improvement()]) },
    { path: compared },
  );

  await tab(opened.page, "Regressions (0 items)").click();

  await heading(opened.page, "No regressions").waitFor();
  expect(await evidence(opened.page).count()).toBe(0);
}, 30_000);

const unclear = improvement({
  effect: "unclear",
  title: "No field was unknown after the change",
  after: { shown: 0, cameUp: 0, examined: 3 },
  whatWouldSettleIt: "Import a session that searches by a rare field.",
});

test("a comparison that can't tell says what would settle it, and leads there", async () => {
  const saved = [comparison([unclear]), investigation()];
  await using opened = await open(
    {
      sources: sinceTheFinding,
      investigation: oneOf(saved),
    },
    { path: compared },
  );
  const { page } = opened;

  expect(await page.getByRole("tab").allInnerTexts()).toEqual([
    expect.stringMatching(/^Can’t tell\s+1/),
    "Sources",
  ]);
  await page.getByText("never came up after").waitFor();
  await page.getByText("Import a session that searches by a rare field.").waitFor();
  await page.getByRole("button", { name: "Compare with other sources" }).click();

  const change = page.getByRole("textbox", { name: "What did you change?" });
  expect(await change.inputValue()).toBe("The error names the field.");
}, 30_000);

// Records added to a session since can show that it started earlier than it seemed.
test("comparing again leaves out a source that turned out to start too early", async () => {
  const tried: unknown[] = [];
  const saved = [comparison([unclear]), investigation()];
  await using opened = await open(
    {
      sources: async () => [
        { ...source, id: "next", title: "Find it again.", startedAt: on(27) },
        { ...source, id: "last", title: "Sort the list.", startedAt: on(20) },
        source,
      ],
      investigation: oneOf(saved),
      startComparison: async (_workspace, given) => {
        tried.push(given);
        return { id: "compared" };
      },
    },
    { path: compared },
  );
  const { page } = opened;

  await page.getByRole("button", { name: "Compare with other sources" }).click();
  await page.getByText("1 of 1 chosen").waitFor();
  await page.getByRole("button", { name: "Compare" }).click();

  await expect.poll(() => tried).toMatchObject([{ after: ["next"] }]);
}, 30_000);

test("a comparison says why a change made no difference, with nothing left to settle", async () => {
  const same = { shown: 3, cameUp: 3, examined: 3 };
  const unchanged = improvement({
    effect: "unchanged",
    title: "Agents still guess a field",
    before: same,
    after: same,
  });
  await using opened = await open(
    { investigation: async () => comparison([unchanged]) },
    { path: compared },
  );
  const { page } = opened;

  expect(await page.getByRole("tab").allInnerTexts()).toEqual([
    expect.stringMatching(/^No change\s+1/),
    "Sources",
  ]);
  await heading(page, "Why nothing changed").waitFor();
  expect(await page.getByText("What would settle it").count()).toBe(0);
}, 30_000);

test("a comparison tells someone who waits how it ended", async () => {
  const underWay = comparison([], { progress: "underWay" });
  await using opened = await open(
    { investigation: inTurn([underWay, investigation(), underWay, comparison(), comparison()]) },
    { path: compared },
  );
  const { page } = opened;

  await page.getByText("No result yet").waitFor();
  await tab(page, /^Improvements/).waitFor();

  const said = page.getByText("The analysis finished with 1 improvement and 1 regression");
  expect(await said.count()).toBe(1);
}, 30_000);

test("a finding shows what was tried", async () => {
  const about = { finding: 1, startedAt: on(27) };
  const difference = improvement();
  const checks = [
    { ...about, id: "compared", change: "Named the field.", progress: "finished", difference },
    { ...about, id: "late", change: "Added a hint.", progress: "timedOut", difference: null },
    {
      ...about,
      id: "else",
      finding: 2,
      change: "Not this one.",
      progress: "failed",
      difference: null,
    },
  ] as const;
  await using opened = await open(
    { investigation: async () => investigation({ checks: [...checks] }) },
    { path: `${investigations}/looked/findings/1` },
  );
  const { page } = opened;

  await page.getByRole("button", { name: "Check another change" }).waitFor();
  const entries = await lines(page, "What was tried").allInnerTexts();
  expect(entries).toEqual([
    expect.stringMatching(/Named the field\.\s+Fewer agents guess.*Improvement.*2 of 2 before/s),
    expect.stringMatching(/Added a hint\.\s+.*ran out of time/s),
  ]);
  const link = page.getByRole("link", { name: "Named the field." });
  expect(await link.getAttribute("href")).toBe(compared);
}, 30_000);

/** A comparison whose Finding was deleted since, and two of whose Sources were gone before. */
const withoutItsFinding = { finding: null, baselineRemoved: 2 };

const listed = (
  id: string,
  change: string,
  came: Partial<ComparisonSummary>,
): ComparisonSummary => {
  const none = { improvements: 0, regressions: 0, unchanged: false, unclear: false };
  return { ...comparison(), id, change, sources: 6, ...none, ...came };
};

test("the list tells comparisons from questions by what came of them", async () => {
  await using opened = await open(
    {
      investigations: async () => [
        listed("a", "Named it.", { improvements: 1, regressions: 2 }),
        listed("b", "Hinted.", { unclear: true }),
        listed("c", "Reworded.", { unchanged: true }),
      ],
    },
    { path: investigations },
  );
  const row = (name: string) => opened.page.getByRole("row", { name });

  expect(await row("Named it.").innerText()).toMatch(/1 improvement\s+2 regressions/);
  expect(await row("Hinted.").innerText()).toContain("Can’t tell");
  expect(await row("Reworded.").innerText()).toContain("No change");
}, 30_000);

const unfinished = [
  { progress: "underWay", says: "Under way" },
  { progress: "timedOut", says: "Ran out of time" },
  { progress: "failed", says: "Failed" },
  { progress: "interrupted", says: "Interrupted" },
  { progress: "cancelled", says: "Stopped" },
] as const;

test("the list says what came of a question, and why nothing came of either kind", async () => {
  const asked = { ...investigation(), sources: 3 };
  await using opened = await open(
    {
      investigations: async () => [
        { ...asked, id: "found", question: "What was found?", findings: 2 },
        { ...asked, id: "none", question: null, findings: 0 },
        ...unfinished.flatMap(({ progress }) => [
          {
            ...asked,
            id: `asked-${progress}`,
            question: `Asked: ${progress}`,
            findings: 0,
            progress,
          },
          { ...listed(`tried-${progress}`, `Tried: ${progress}`, {}), progress },
        ]),
      ],
    },
    { path: investigations },
  );
  const row = (name: string) => opened.page.getByRole("row", { name });

  expect(await row("What was found?").innerText()).toMatch(/2 findings\s+3\s+Claude Code/);
  expect(await row("What helps agents, and what gets in their way?").innerText()).toContain("None");
  for (const { progress, says } of unfinished) {
    expect(await row(`Asked: ${progress}`).innerText()).toContain(says);
    expect(await row(`Tried: ${progress}`).innerText()).toContain(says);
  }
}, 30_000);

test("a comparison that ran out of time can be changed and started again", async () => {
  const over = comparison([], { progress: "timedOut", analyst: "codex" });
  const saved = [over, investigation()];
  await using opened = await open(
    {
      sources: sinceTheFinding,
      investigation: oneOf(saved),
    },
    { path: compared },
  );
  const { page } = opened;

  await page.getByText("No result", { exact: true }).waitFor();
  await page.getByRole("table", { name: "3 from after the change" }).waitFor();
  await page.getByRole("link", { name: "Agents guess the names of fields" }).waitFor();
  await page.getByRole("button", { name: "Choose fewer sources" }).click();

  await page.getByText("1 of 2 chosen").waitFor();
  expect(await page.getByRole("combobox", { name: "Compare with" }).innerText()).toBe("Codex");
}, 30_000);

const withoutResult = [
  {
    progress: "timedOut",
    says: "Claude Code ran out of time",
    advice: "to compare the sources and",
  },
  { progress: "failed", says: "Claude Code couldn’t finish", advice: "is signed in" },
  {
    progress: "interrupted",
    says: "Friction stopped before the analysis finished",
    advice: "Nothing it found",
  },
  { progress: "cancelled", says: "This analysis was stopped", advice: "Nothing it found" },
] as const;
test.for(withoutResult)(
  "a comparison that $progress says so, beside what it compared",
  { timeout: 30_000 },
  async ({ progress, says, advice }) => {
    await using opened = await open(
      { investigation: async () => comparison([], { progress }) },
      { path: compared },
    );
    const { page } = opened;

    await page.getByText(says).waitFor();
    await page.getByText(advice).waitFor();
    await page.getByText("No result", { exact: true }).waitFor();
    expect(await page.getByRole("table").count()).toBe(2);
    await page.getByRole("table", { name: "3 from after the change" }).waitFor();
    await page.getByRole("table", { name: "3 from before" }).waitFor();
  },
);

test("a person follows a comparison", async () => {
  const underWay = { lookingSeconds: 245, checkingSeconds: null };
  const looking = comparison([], { progress: "underWay", underWay });
  const checking = { ...looking, underWay: { lookingSeconds: 245, checkingSeconds: 70 } };
  let current = looking;
  await using opened = await open({ investigation: async () => current }, { path: compared });
  const { page } = opened;

  await page.getByText("Claude Code is comparing 6 sources").waitFor();
  await page.getByText("Comparing the sources for 4 minutes").waitFor();
  current = checking;
  await page.getByText("Compared the sources in 4 minutes").waitFor();
  await page.getByText("Checking claims for 1 minute").waitFor();
  expect(await page.getByText("No result yet").count()).toBe(1);
}, 30_000);

test("a comparison whose finding was deleted leads only to the investigations", async () => {
  await using opened = await open(
    { investigation: async () => comparison([], { ...withoutItsFinding, progress: "timedOut" }) },
    { path: compared },
  );
  const { page } = opened;
  const trail = page.getByRole("navigation", { name: "Breadcrumb" });

  await page.getByText("Claude Code ran out of time").waitFor();
  expect(await trail.getByRole("link").allInnerTexts()).toEqual(["Investigations"]);
  // Nobody can start it again without the Finding.
  expect(await page.getByRole("button", { name: "Choose fewer sources" }).count()).toBe(0);
}, 30_000);

test("a comparison says how many sources from before were gone when it started", async () => {
  await using opened = await open(
    { investigation: async () => comparison(undefined, withoutItsFinding) },
    { path: `${compared}?tab=sources` },
  );

  const gone = opened.page.getByText("2 more had been removed before this comparison.");
  await expect.poll(() => gone.count()).toBe(1);
}, 30_000);

test("a person deletes a comparison", async () => {
  await using opened = await open({}, { path: compared });
  const { page } = opened;

  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Delete comparison" }).click();
  await heading(page, "Delete this comparison?").waitFor();
  await page.getByText("What it found goes with it. The sources it compared stay.").waitFor();
  await page.getByRole("button", { name: "Delete comparison" }).click();
  await page.getByText("Comparison deleted").waitFor();

  expect(new URL(page.url()).pathname).toBe(investigations);
}, 30_000);

test("a comparison has no findings to open", async () => {
  await using opened = await open({}, { path: `${compared}/findings/1` });

  await expect.poll(() => opened.page.getByText("This page isn’t here").count()).toBe(1);
}, 30_000);

test("an investigation shows every source it examined, and which was removed", async () => {
  await using opened = await open({}, { path: `${investigations}/looked` });
  const { page } = opened;

  await page.getByRole("table", { name: "3 sources" }).waitFor();
  const rows = await page.getByRole("row").allInnerTexts();
  expect(rows).toEqual([
    expect.stringMatching(/Source\s+Agent\s+Failed MCP calls/),
    expect.stringMatching(/S1\s*Fix the test\.\s+Claude Code\s+2 of 3/),
    expect.stringMatching(/S2\s*Removed source/),
    expect.stringMatching(/S3\s*Close it\.\s+Claude Code\s+None/),
  ]);
}, 30_000);

test.for([
  { ended: investigation(), says: "The analysis finished with 1 finding" },
  { ended: investigation({ findings: [] }), says: "The analysis finished with no findings" },
  { ended: comparison([unclear]), says: "The analysis finished with no clear answer" },
  {
    ended: comparison([improvement({ effect: "unchanged" })]),
    says: "The analysis finished with no change to the finding",
  },
  { ended: comparison([], { progress: "failed" }), says: "Claude Code couldn’t finish" },
])("someone who waits hears: $says", { timeout: 30_000 }, async ({ ended, says }) => {
  let current: Investigation = { ...ended, progress: "underWay" };
  await using opened = await open(
    { investigation: async () => current },
    { path: `${investigations}/${ended.id}` },
  );
  const { page } = opened;

  await page.getByRole("button", { name: "Stop" }).waitFor();
  current = ended;

  const told = page.getByRole("status").getByText(says);
  await told.waitFor({ state: "attached" });
  expect(await told.count()).toBe(1);
});

const withoutFindings = [
  { progress: "timedOut", says: "Claude Code ran out of time" },
  { progress: "failed", says: "Claude Code couldn’t finish" },
  { progress: "interrupted", says: "Friction stopped before the analysis finished" },
  { progress: "cancelled", says: "This analysis was stopped" },
  { progress: "finished", says: "Nothing in these sources seemed worth your attention." },
] as const;
test.for(withoutFindings)(
  "an investigation that $progress without findings says so",
  { timeout: 30_000 },
  async ({ progress, says }) => {
    await using opened = await open(
      { investigation: async () => investigation({ progress, findings: [] }) },
      { path: `${investigations}/looked` },
    );

    await opened.page.getByText(says).waitFor();
    expect(await opened.page.getByText("No findings", { exact: true }).count()).toBe(1);
  },
);

test("a person reviews a session before importing it", async () => {
  const saved: string[] = [];
  const confirm = async (id: string) => {
    saved.push(id);
    return { source: source.id, added: 11 };
  };
  await using opened = await open({ confirm });
  const { page } = opened;

  await page.getByRole("button", { name: "Import a session" }).click();
  await page.getByRole("link", { name: /Add a dark theme Codex in ~\/code\/web/ }).click();
  await page.getByText("This session isn’t imported yet").waitFor();
  // What Friction hid opens first.
  await page.getByText("Content of 5").waitFor();
  expect(await lines(page).nth(3).innerText()).toContain("Credential hidden");
  expect(saved).toEqual([]);

  await page.getByRole("button", { name: "Import", exact: true }).click();
  await page.getByText("Session imported").waitFor();

  expect(saved).toEqual(["review"]);
  expect(new URL(page.url()).pathname).toBe(`${sources}/fixed`);
}, 30_000);

test("a session with more to import shows only what's new", async () => {
  const isMore = { source: source.id, from: 8, added: 3, clients: ["codex", "work.laptop"] };
  await using opened = await open(
    {
      sessions: async () => ({
        sessions: [session({ imported: { source: source.id, hasNew: true } })],
        unfinished: false,
        older: false,
      }),
      review: async () => review(isMore),
      confirm: async () => ({ source: source.id, added: 3 }),
    },
    { path: choose },
  );
  const { page } = opened;

  await page.getByRole("link", { name: /New activity/ }).click();
  await page.getByText("This session has 3 new records").waitFor();

  expect(await lines(page, "What’s new").allInnerTexts()).toHaveLength(3);
  expect(await page.getByRole("main").innerText()).toContain(
    "Agents connected as codex and work.laptop can read what you save there.",
  );
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await page.getByText("3 records added").waitFor();
}, 30_000);

test("an imported session leads to its source", async () => {
  const done = session({ imported: { source: source.id, hasNew: false } });
  await using opened = await open(
    { sessions: async () => ({ sessions: [done], unfinished: false, older: false }) },
    { path: choose },
  );

  await opened.page.getByRole("link", { name: /Imported/ }).click();

  await expect.poll(() => new URL(opened.page.url()).pathname).toBe(`${sources}/fixed`);
}, 30_000);

test("an imported session can't be imported again while its source loads", async () => {
  const loaded = Promise.withResolvers<undefined>();
  const confirm = vi.fn<WebData["confirm"]>(async () => ({ source: source.id, added: 11 }));
  await using opened = await open(
    { confirm, source: () => loaded.promise },
    { path: `${choose}/new` },
  );
  const { page } = opened;

  await page.getByRole("button", { name: "Import", exact: true }).click();
  await expect.poll(() => confirm.mock.calls.length).toBe(1);
  await page.waitForTimeout(300);
  const isDisabled = await page.getByRole("button", { name: /^Import/ }).isDisabled();
  loaded.resolve(undefined);

  expect(isDisabled).toBe(true);
}, 30_000);

test("importing again after a failure saves what was reviewed", async () => {
  const saved: string[] = [];
  const reviews = [review({ id: "first" }), review({ id: "second" })];
  const answers = [couldNotSave, { source: source.id, added: 11 }];
  await using opened = await open(
    {
      review: inTurn(reviews),
      confirm: async (id) => {
        saved.push(id);
        return inTurn(answers)();
      },
    },
    { path: `${choose}/new` },
  );
  const { page } = opened;

  await page.getByRole("button", { name: "Import", exact: true }).click();
  await page.getByText("Friction couldn’t save it to Acme.").waitFor();
  await page.getByRole("button", { name: "Try again" }).click();
  await page.getByText("Session imported").waitFor();

  expect(saved).toEqual(["first", "second"]);
}, 30_000);

test("a session that changed after a failure is shown again before it's saved", async () => {
  const saved: string[] = [];
  const reviews = [review(), review({ id: "changed", clients: ["codex"] })];
  await using opened = await open(
    {
      review: inTurn(reviews),
      confirm: async (id) => {
        saved.push(id);
        return couldNotSave;
      },
    },
    { path: `${choose}/new` },
  );
  const { page } = opened;

  await page.getByRole("button", { name: "Import", exact: true }).click();
  await page.getByRole("button", { name: "Try again" }).click();
  await page.getByText("Agents connected as codex can read what you save there.").waitFor();
  await page.getByText("This session changed since you reviewed it").first().waitFor();

  expect(saved).toEqual(["review"]);
}, 30_000);

test("trying a record again keeps the version under review", async () => {
  const reviewed = vi.fn<WebData["review"]>(async () => review());
  const loaded = await sampleData().reviewedRecords("review", [1]);
  const reviewedRecords = inTurn([{ problem: "This record didn’t load." }, loaded]);
  await using opened = await open({ review: reviewed, reviewedRecords }, { path: `${choose}/new` });
  const { page } = opened;

  await page.getByRole("button", { name: "Try again" }).click();
  await page.getByText("Content of 1").waitFor();

  expect(reviewed).toHaveBeenCalledTimes(1);
}, 30_000);

test("cancelling a review forgets it", async () => {
  const cancelled: string[] = [];
  const cancel = async (id: string) => void cancelled.push(id);
  await using opened = await open({ cancel }, { path: `${choose}/new` });

  await opened.page.getByRole("button", { name: "Cancel" }).click();
  await opened.page.waitForURL((url) => url.pathname === sources);

  expect(cancelled).toEqual(["review"]);
}, 30_000);

test("an import that started can't be cancelled, and leaves a person who left where they are", async () => {
  const saved = Promise.withResolvers<{ source: string; added: number }>();
  const sourcesLoaded = vi.fn<WebData["sources"]>(async () => [source]);
  await using opened = await open(
    { confirm: () => saved.promise, sources: sourcesLoaded },
    { path: `${choose}/new` },
  );
  const { page } = opened;

  await page.getByRole("button", { name: "Import", exact: true }).click();
  await page.getByRole("button", { name: "Importing…" }).waitFor();
  expect(await page.getByRole("button", { name: "Cancel" }).isDisabled()).toBe(true);
  await page.getByRole("link", { name: "Sources" }).first().click();
  await page.waitForURL((url) => url.pathname === sources);
  await page.getByRole("link", { name: "Fix the test." }).waitFor();
  const loadedBefore = sourcesLoaded.mock.calls.length;
  saved.resolve({ source: source.id, added: 11 });

  // The page shows the new Source once saving ends.
  await expect.poll(() => sourcesLoaded.mock.calls.length).toBeGreaterThan(loadedBefore);
  await page.waitForTimeout(300);
  expect(new URL(page.url()).pathname).toBe(sources);
}, 30_000);

test("a session that couldn't be read is read again when a person comes back to it", async () => {
  const problem = "It’s still being written. Try again in a moment.";
  await using opened = await open({ review: inTurn([{ problem }, review()]) }, { path: choose });
  const { page } = opened;

  await page.getByRole("link", { name: /Add a dark theme/ }).click();
  await page.getByText(problem).waitFor();
  await page.waitForTimeout(1000);
  await page.goBack();
  await page.getByRole("link", { name: /Add a dark theme/ }).click();

  await page.getByText("This session isn’t imported yet").waitFor();
  expect(await page.getByText(problem).count()).toBe(0);
}, 30_000);

test("a list that ran out of time reads further, and says how to find what it leaves out", async () => {
  const lists = [
    { sessions: [], unfinished: true, older: false },
    { sessions: [session()], unfinished: false, older: true },
  ];
  await using opened = await open({ sessions: inTurn(lists) }, { path: choose });
  const { page } = opened;

  await page.getByRole("link", { name: /Add a dark theme/ }).waitFor();

  expect(await page.getByRole("dialog").innerText()).toContain("Search to find older sessions.");
}, 30_000);

test("a search narrows the sessions to choose from", async () => {
  await using opened = await open({}, { path: choose });
  const { page } = opened;

  await page.getByRole("searchbox", { name: "Search sessions" }).fill("light");
  await page.getByText("No sessions match.").waitFor();
  await page.getByRole("searchbox", { name: "Search sessions" }).fill("dark");

  await expect.poll(() => page.getByRole("link", { name: /Add a dark theme/ }).count()).toBe(1);
}, 30_000);

test("a computer without sessions says where they would come from", async () => {
  await using opened = await open(
    { sessions: async () => ({ sessions: [], unfinished: false, older: false }) },
    { path: choose },
  );

  const dialog = opened.page.getByRole("dialog", { name: "No sessions on this computer" });
  expect(await dialog.innerText()).toContain("Claude Code and Codex");
}, 30_000);

test("a person without a workspace creates one first", async () => {
  const workspaces: Workspace[] = [];
  const createWorkspace = vi.fn<WebData["createWorkspace"]>(async (name) => {
    const created = { id: name, name };
    workspaces.push(created);
    return created;
  });
  createWorkspace.mockResolvedValueOnce({ problem: "Start with a letter." });
  await using opened = await open({
    workspaces: async () => workspaces,
    createWorkspace,
    sources: async () => [],
  });
  const { page } = opened;

  await page.getByRole("textbox", { name: "Name" }).fill("!");
  await page.getByRole("button", { name: "Create workspace" }).click();
  await page.getByText("Start with a letter.").waitFor();
  await page.getByRole("textbox", { name: "Name" }).fill("Acme");
  await page.keyboard.press("Enter");

  await page.getByText("No sources yet").waitFor();
  expect(new URL(page.url()).pathname).toBe(sources);
}, 30_000);

test("a workspace can't be created again while its sources load", async () => {
  const loaded = Promise.withResolvers<[]>();
  const createWorkspace = vi.fn<WebData["createWorkspace"]>(async (name) => ({ id: name, name }));
  await using opened = await open({
    workspaces: async () => createWorkspace.mock.calls.map(([name]) => ({ id: name, name })),
    createWorkspace,
    sources: () => loaded.promise,
  });
  const { page } = opened;

  await page.getByRole("textbox", { name: "Name" }).fill("Acme");
  await page.keyboard.press("Enter");
  await expect.poll(() => createWorkspace.mock.calls.length).toBe(1);
  await page.waitForTimeout(300);
  await page.getByRole("textbox", { name: "Name" }).press("Enter");
  await page.waitForTimeout(300);
  loaded.resolve([]);

  expect(createWorkspace).toHaveBeenCalledTimes(1);
}, 30_000);

test("search opens a source", async () => {
  await using opened = await open();
  const { page } = opened;

  await page.keyboard.press("ControlOrMeta+k");
  await page.getByRole("combobox").fill("fix");
  await page.getByRole("option", { name: /Fix the test/ }).click();

  await expect.poll(() => new URL(page.url()).pathname).toBe(`${sources}/fixed`);
}, 30_000);

test("an address that leads nowhere offers a way back", async () => {
  await using opened = await open({}, { path: `${sources}/gone` });

  await opened.page.getByRole("button", { name: "Go to sources" }).click();

  await expect.poll(() => new URL(opened.page.url()).pathname).toBe(sources);
}, 30_000);

test("a person can try again after a page fails", async () => {
  const load = vi.fn<WebData["source"]>(async () => ({ ...source, moments }));
  load.mockRejectedValueOnce(new Error("Something went wrong."));
  await using opened = await open({ source: load });
  const { page } = opened;

  await page.goto(new URL(`${sources}/fixed`, page.url()).href);
  await untilReady(page);
  await page.getByRole("button", { name: "Try again" }).click();

  await expect.poll(() => page.getByText("Content of 4").count()).toBe(1);
}, 30_000);

const unreadable = { problem: "This version of Friction can’t read it." };

test.for([
  ["an investigation", `${investigations}/looked`],
  ["a finding", `${investigations}/looked/findings/1`],
  ["the form to check a finding", `${investigations}/looked/findings/1/check`],
  ["a source", `${sources}/fixed`],
] as const)("%s that can't be read says why", { timeout: 30_000 }, async ([, path]) => {
  await using opened = await open(
    { investigation: async () => unreadable, source: async () => unreadable },
    { path },
  );

  expect(await opened.page.getByRole("main").innerText()).toContain(unreadable.problem);
});

test("evidence that can't be read says why, beside its finding", async () => {
  await using opened = await open(
    { source: async () => unreadable },
    { path: `${investigations}/looked/findings/1` },
  );

  const name = opened.page.getByRole("heading", { level: 1 });
  expect(await name.innerText()).toBe("Agents guess the names of fields");
  expect(await evidence(opened.page).innerText()).toContain(unreadable.problem);
}, 30_000);

test("a page runs only the scripts it came with", async () => {
  await using opened = await open();
  const { page } = opened;

  const injected = page.addScriptTag({ content: "document.title = 'Injected'" });

  await expect(injected).rejects.toThrow("Content Security Policy");
  expect(await page.title()).toBe("Sources | Friction");
}, 30_000);

test("development serves the pages from their source", async () => {
  await using opened = await open({}, { pages: () => pagesFromSource(0), timeout: 50_000 });

  await opened.page.getByRole("link", { name: "Fix the test." }).click();

  await expect.poll(() => opened.page.getByText("Content of 4").count()).toBe(1);
}, 60_000);

test("a first import that takes long says why", async () => {
  const found = Promise.withResolvers<{ sessions: []; unfinished: boolean; older: boolean }>();
  await using opened = await open({ sessions: () => found.promise }, { path: choose });

  await opened.page.getByText("The first time on a computer, this can take a minute.").waitFor();
  found.resolve({ sessions: [], unfinished: false, older: false });

  expect(await opened.page.getByRole("dialog").count()).toBe(1);
}, 30_000);
