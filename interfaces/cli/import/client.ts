import { resolve } from "node:path";
import { Effect, Schema } from "effect";
import { developerRequest } from "../developer-client.ts";
import { importPath, Summary, Page, Saved, type ImportRequest } from "./contract.ts";
import { cliCommand, shellQuote, uncertainChange, type CliSettings } from "../commands.ts";
import { recordScreens, visible } from "../record-display.ts";
import { interactiveTerminal, terminal, type Ask } from "../terminal.ts";
import { workspaceArgs, workspaceSelection, workspaceRecovery } from "../workspaces/client.ts";
import { WorkspaceFailure } from "../workspaces/contract.ts";

export function requestImport(settings: CliSettings, body: object, unavailable?: string) {
  // Reading and scanning a large session can take longer than a local API query.
  const timeoutMs =
    "action" in body && (body.action === "preview" || body.action === "confirm") ? 120_000 : 10_000;
  return developerRequest(settings, importPath, body, WorkspaceFailure, {
    timeoutMs,
    unavailable,
  }).pipe(Effect.mapError((error) => workspaceRecovery(error, settings)));
}

function parse(args: readonly string[], cwd: string) {
  const { positionals, name } = workspaceArgs(args);
  const [command, kind, target] = positionals;
  if (command !== "import" || kind !== "codex" || !target || positionals.length !== 3)
    throw new Error();
  const transcript = Schema.is(Schema.String.check(Schema.isUUID()))(target)
    ? { sessionId: target }
    : { path: resolve(cwd, target) };
  return { name, transcript };
}

type Preview = typeof Summary.Type;

function describe(summary: Preview, settings: CliSettings) {
  const { workspace, clients, sessionId, servers, completedTurns, omittedTurns, pendingTurns } =
    summary;
  const lines = [
    "Codex session " + sessionId,
    "MCP servers   " + (servers.map(visible).join(", ") || "None"),
    "Turns         " +
      completedTurns +
      " completed · omitted " +
      (omittedTurns.join(", ") || "none") +
      " · pending " +
      (pendingTurns.join(", ") || "none"),
  ];
  const { disclosureRefs } = summary;
  const [first] = disclosureRefs;
  if (first) {
    lines.push(
      "Possible prior disclosure of credentials in " + disclosureRefs.map(visible).join(", "),
      "Inspect the cited Records, starting with",
      `  ${cliCommand(settings)} sources show ${shellQuote(visible(first))} --workspace=${shellQuote(workspace)}`,
      "Review access to the Workspace and rotate any exposed credentials.",
      "Reimporting may expose the same text. Verify a sanitized replacement before removing the Source. Removal invalidates its citations.",
    );
  }
  lines.push("Workspace     " + workspace, "Read access   " + (clients.join(", ") || "No clients"));
  return lines.join("\n");
}

function introduction(summary: Preview, settings: CliSettings) {
  const { sourceId, added } = summary;
  return [
    describe(summary, settings),
    (sourceId ? "Append to " + sourceId : "Create a Source") + " · " + added + " new Records",
    "Automatic redaction can miss sensitive information. Review the Records before saving.",
  ].join("\n");
}

function conflict(summary: Preview, settings: CliSettings) {
  const { sourceId, workspace } = summary;
  return [
    describe(summary, settings),
    `The saved history for ${sourceId} in Workspace ${workspace} differs. Nothing changed.`,
    ...(summary.disclosureRefs.length
      ? []
      : ["Check the transcript before replacing the Source. Removal invalidates its citations."]),
  ].join("\n");
}

const confirm = Effect.fn(function* (settings: CliSettings, previewId: string, workspace: string) {
  const request: ImportRequest = { action: "confirm", previewId };
  const unavailable = uncertainChange(settings, workspace);
  const result = yield* requestImport(settings, request, unavailable);
  const saved = yield* Schema.decodeUnknownEffect(Saved)(result).pipe(
    Effect.mapError(() => unavailable),
  );
  return `Saved ${saved.added} Records to ${saved.sourceId} in Workspace ${workspace}.`;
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
  const destination = [
    "Workspace " + workspace,
    sourceId && "Append to " + sourceId,
    "Read access   " + (clients.join(", ") || "No clients"),
  ]
    .filter(Boolean)
    .join(" · ");
  return recordScreens(page.position, page.records).map((screen) => {
    const first = offset + screen.first - page.position + 1;
    const last = first + screen.last - screen.first;
    const range = first === last ? "Addition " + first : `Additions ${first}–${last}`;
    const more = added - last;
    const progress = [
      `${range} of ${added}`,
      screen.continued && `R${screen.first} continued`,
      screen.continues && !screen.continued && `R${screen.last} continues`,
      more > 0 && (more === 1 ? "1 more Record" : more + " more Records"),
    ]
      .filter(Boolean)
      .join(" · ");
    return [screen.text, progress, destination].join("\n\n");
  });
}

function reviewPrompt(screen: string, added: number, more: boolean, hint?: string) {
  const count = added === 1 ? "1 Record" : `all ${added} Records`;
  const step = more ? "[n]ext" : "[r]eview";
  const keys = `${step} · type save to add ${count} · [Enter] cancel\n`;
  return [screen, hint, keys].filter(Boolean).join("\n\n");
}

const review = Effect.fn(function* (
  settings: CliSettings,
  ask: Ask,
  summary: Preview,
  previewId: string,
) {
  const { added } = summary;
  const keepOpen = requestImport(settings, { action: "continue", previewId });

  const askStep = Effect.fn(function* (screen: string, more: boolean, hint: string) {
    let step = parseStep(yield* ask(reviewPrompt(screen, added, more)));
    if (more) return step;
    while (step === "next") {
      yield* keepOpen;
      step = parseStep(yield* ask(reviewPrompt(screen, added, false, hint)));
    }
    return step;
  });

  const showPage = Effect.fn(function* (screens: string[], morePages: boolean) {
    for (const [index, screen] of screens.entries()) {
      const lastOnPage = index === screens.length - 1;
      const step = yield* askStep(screen, morePages || !lastOnPage, "This is the last Record.");
      if (step !== "next" || lastOnPage) return step;
      yield* keepOpen;
    }
    return yield* Effect.fail("Could not display the import preview.");
  });

  let step = yield* askStep(introduction(summary, settings), false, "Type r to start the review.");
  let offset = 0;
  while (step === "review" || step === "next") {
    if (step === "review") offset = 0;
    const data = yield* requestImport(settings, { action: "inspect", previewId, offset });
    const page = yield* Schema.decodeUnknownEffect(Page)(data);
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
  usage: string,
  ask?: Ask,
) {
  const { name, transcript } = yield* Effect.try({
    try: () => parse(args, cwd),
    catch: () => usage,
  });
  if (!ask && !interactiveTerminal())
    return yield* Effect.fail(
      "Import requires an interactive terminal. Repeat the original command there with the same Workspace selection, without pipes or redirection.",
    );
  const selection = yield* workspaceSelection(cwd, name);
  const request: ImportRequest = { action: "preview", selection, transcript };
  const data = yield* requestImport(settings, request);
  const summary = yield* Schema.decodeUnknownEffect(Summary)(data);
  const { previewId, sourceId, workspace } = summary;
  if (summary.outcome === "duplicate")
    return `${describe(summary, settings)}\nAlready imported as ${sourceId} in Workspace ${workspace}. No new Records.`;
  if (summary.outcome === "conflict") return yield* Effect.fail(conflict(summary, settings));
  if (!previewId) return yield* Effect.fail("Could not open the import preview.");
  const step = yield* review(settings, ask ?? terminal, summary, previewId).pipe(
    Effect.onError(() => Effect.ignore(requestImport(settings, { action: "cancel", previewId }))),
  );
  if (step === "cancel") return "Cancelled. No Records saved.";
  return yield* confirm(settings, previewId, workspace);
});
