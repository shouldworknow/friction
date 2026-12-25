import type { SessionRefused } from "@friction/ingestion/core";
import type { SourceType } from "@friction/sources/core";
import { resolve } from "node:path";
import { Effect, Match, Schema } from "effect";
import { agentHome, chooseAgent, unresolvedHome } from "../agent-home.ts";
import { developerRequest, readResponse } from "../developer-client.ts";
import { ImportFailure, importPath, Summary, Page, Saved, type ImportRequest } from "./contract.ts";
import { cliCommand, shellQuote, uncertainChange, type CliSettings } from "../commands.ts";
import { fields, inline, lines, type Output, sections, text } from "../output.ts";
import { sessionLabels } from "../session-labels.ts";
import { recordScreens } from "../record-display.ts";
import { interactiveTerminal, terminal, type Ask } from "../terminal.ts";
import { noMore, readArguments, required, type Usage } from "../usage.ts";
import { workspaceArgs, workspaceSelection, workspaceFailures } from "../workspaces/client.ts";

export function sendImport(
  settings: CliSettings,
  body: object,
  options: { timeoutMs: number; unavailable?: string | undefined },
) {
  return developerRequest(settings, importPath, body, {
    ...options,
    failure: ImportFailure,
    explain: Match.valueTags({
      ...workspaceFailures(settings),
      InvalidSource: () => "Invalid redacted Source.",
      NoSuchAddition: () => "No additions at that position.",
      PreviewUnavailable: () => "This preview is unavailable or expired. Preview the import again.",
      RecordTooLarge: () => "A Record is too large to read back safely.",
      SessionRefused: ({ message }: SessionRefused) => text`${message}`,
      StalePreview: () =>
        "The Workspace, its access or the Source changed. Preview the import again.",
      UncheckedDisclosure: () => "Cannot check saved Records for prior disclosure.",
      UnreadableRecord: () => "Invalid saved Record.",
    }),
  });
}

function requestImport(settings: CliSettings, request: ImportRequest, unavailable?: string) {
  // Reading and scanning a large session can take longer than a local API query.
  const scansSession = request.action === "preview" || request.action === "confirm";
  const timeoutMs = scansSession ? 120_000 : 10_000;
  return sendImport(settings, request, { timeoutMs, unavailable });
}

export const importUsage: Usage = [
  [
    "import <codex|claude> <session-id|path> [--workspace <name>]",
    "Review and save masked Records",
  ],
];

function parse(args: readonly string[]) {
  const { positionals, name } = workspaceArgs(args);
  const [, agent, target, ...extra] = positionals;
  const type = chooseAgent("import", agent);
  noMore("import", extra, true);
  return { name, type, target: required("import", target, "a session ID or path") };
}

// The server may have started with a different agent home, so send this terminal's.
function selectTranscript(type: SourceType, cwd: string, target: string) {
  const isSession = Schema.is(Schema.String.check(Schema.isUUID()))(target);
  if (!isSession) return Effect.succeed({ path: resolve(cwd, target) });
  return Effect.try({
    try: () => ({ sessionId: target, agentHome: agentHome(type) }),
    catch: () => unresolvedHome(type),
  });
}

type Preview = typeof Summary.Type;

const listed = (values: readonly (string | number)[], none: string) => values.join(", ") || none;

function describe(summary: Preview, settings: CliSettings) {
  const {
    workspace,
    clients,
    type,
    sessionId,
    servers,
    completedTurns,
    omittedTurns,
    pendingTurns,
  } = summary;
  return lines([
    fields({
      [sessionLabels[type]]: sessionId,
      "MCP servers": listed(servers, "None"),
      Turns: `${completedTurns} completed · omitted ${listed(omittedTurns, "none")} · pending ${listed(pendingTurns, "none")}`,
    }),
    disclosureWarning(summary, settings),
    fields({ Workspace: workspace, "Read access": listed(clients, "No clients") }),
  ]);
}

function disclosureWarning({ workspace, disclosureRefs }: Preview, settings: CliSettings) {
  const [first] = disclosureRefs;
  if (!first) return undefined;
  return lines([
    text`Possible prior disclosure of credentials in ${disclosureRefs.join(", ")}`,
    text`Inspect the cited Records, starting with`,
    text`  ${cliCommand(settings)} sources show ${shellQuote(first)} --workspace=${shellQuote(workspace)}`,
    text`Review access to the Workspace and rotate any exposed credentials.`,
    text`Reimporting may expose the same text. Verify a sanitized replacement before removing the Source. Removal invalidates its citations.`,
  ]);
}

function introduction(summary: Preview, settings: CliSettings) {
  const { sourceId, added } = summary;
  return lines([
    describe(summary, settings),
    text`${sourceId ? `Append to ${sourceId}` : "Create a Source"} · ${added} new Records`,
    text`Automatic redaction can miss sensitive information. Review the Records before saving.`,
  ]);
}

function conflict(summary: Preview, settings: CliSettings) {
  const { sourceId, workspace, disclosureRefs } = summary;
  return lines([
    describe(summary, settings),
    text`The saved history for ${sourceId ?? "this session"} in Workspace ${workspace} differs. Nothing changed.`,
    !disclosureRefs.length &&
      text`Check the transcript before replacing the Source. Removal invalidates its citations.`,
  ]);
}

const confirm = Effect.fn(function* (settings: CliSettings, previewId: string, workspace: string) {
  const request: ImportRequest = { action: "confirm", previewId };
  const unavailable = uncertainChange(settings, workspace);
  const result = yield* requestImport(settings, request, unavailable);
  const saved = yield* Schema.decodeUnknownEffect(Saved)(result).pipe(
    Effect.mapError(() => unavailable),
  );
  return text`Saved ${saved.added} Records to ${saved.sourceId} in Workspace ${workspace}.`;
});

type Step = "confirm" | "cancel" | "review" | "next";

function parseStep(answer: string): Step {
  switch (answer.trim().toLowerCase()) {
    case "save":
      return "confirm";
    case "r":
    case "review":
      return "review";
    case "n":
    case "next":
      return "next";
    default:
      return "cancel";
  }
}

function reviewScreens(page: typeof Page.Type, offset: number, summary: Preview) {
  const { workspace, clients, sourceId, added } = summary;
  const destination = inline([
    text`Workspace ${workspace}`,
    sourceId !== null && text`Append to ${sourceId}`,
    text`Read access ${listed(clients, "No clients")}`,
  ]);
  return recordScreens(page.position, page.records).map((screen) => {
    const first = offset + screen.first - page.position + 1;
    const last = first + screen.last - screen.first;
    const more = added - last;
    const progress = inline([
      text`${first === last ? `Addition ${first}` : `Additions ${first}–${last}`} of ${added}`,
      screen.continued && text`R${screen.first} continued`,
      screen.continues && !screen.continued && text`R${screen.last} continues`,
      more > 0 && text`${more} more ${more === 1 ? "Record" : "Records"}`,
    ]);
    return sections([screen.text, progress, destination]);
  });
}

function reviewPrompt(screen: Output, added: number, more: boolean, hint?: Output) {
  const count = added === 1 ? "1 Record" : `all ${added} Records`;
  const step = more ? "[n]ext" : "[r]eview";
  const keys = text`${step} · type save to add ${count} · [Enter] cancel\n`;
  return sections([screen, hint, keys]);
}

const review = Effect.fn(function* (
  settings: CliSettings,
  ask: Ask,
  summary: Preview,
  previewId: string,
) {
  const { added } = summary;
  const keepOpen = requestImport(settings, { action: "continue", previewId });

  const askStep = Effect.fn(function* (screen: Output, more: boolean, hint: Output) {
    let step = parseStep(yield* ask(reviewPrompt(screen, added, more)));
    if (more) return step;
    while (step === "next") {
      yield* keepOpen;
      step = parseStep(yield* ask(reviewPrompt(screen, added, false, hint)));
    }
    return step;
  });

  const showPage = Effect.fn(function* (screens: Output[], morePages: boolean) {
    for (const [index, screen] of screens.entries()) {
      const lastOnPage = index === screens.length - 1;
      const step = yield* askStep(screen, morePages || !lastOnPage, text`This is the last Record.`);
      if (step !== "next" || lastOnPage) return step;
      yield* keepOpen;
    }
    return yield* Effect.fail("Could not display the import preview.");
  });

  let step = yield* askStep(
    introduction(summary, settings),
    false,
    text`Type r to start the review.`,
  );
  let offset = 0;
  while (step === "review" || step === "next") {
    if (step === "review") offset = 0;
    const data = yield* requestImport(settings, { action: "inspect", previewId, offset });
    const page = yield* readResponse(Page, data);
    const screens = reviewScreens(page, offset, summary);
    offset += page.records.length;
    step = yield* showPage(screens, offset < added);
  }

  if (step === "cancel") yield* requestImport(settings, { action: "cancel", previewId });
  return step;
});

export const importCommand = Effect.fn(function* (
  settings: CliSettings,
  cwd: string,
  args: readonly string[],
  ask?: Ask,
) {
  const { name, type, target } = yield* readArguments(importUsage, () => parse(args));
  if (!ask && !interactiveTerminal())
    return yield* Effect.fail(
      "Import requires an interactive terminal. Repeat the original command there with the same Workspace selection, without pipes or redirection.",
    );
  const selection = yield* workspaceSelection(cwd, name);
  const transcript = yield* selectTranscript(type, cwd, target);
  const request: ImportRequest = { action: "preview", type, selection, transcript };
  const data = yield* requestImport(settings, request);
  const summary = yield* readResponse(Summary, data);
  const { previewId, sourceId, workspace } = summary;
  if (summary.outcome === "duplicate")
    return lines([
      describe(summary, settings),
      text`Already imported as ${sourceId ?? "a Source"} in Workspace ${workspace}. No new Records.`,
    ]);
  if (summary.outcome === "conflict") return yield* Effect.fail(conflict(summary, settings));
  if (!previewId) return yield* Effect.fail("Could not open the import preview.");
  const step = yield* review(settings, ask ?? terminal, summary, previewId).pipe(
    Effect.onError(() => Effect.ignore(requestImport(settings, { action: "cancel", previewId }))),
  );
  if (step === "cancel") return text`Cancelled. No Records saved.`;
  return yield* confirm(settings, previewId, workspace);
});
