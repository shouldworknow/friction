import { Effect, Schema } from "effect";
import { parseOptions, type CliSettings } from "../commands.ts";
import { developerRequest, readResponse } from "../developer-client.ts";
import { lines, text } from "../output.ts";
import { noMore, readArguments, type Usage } from "../usage.ts";
import { openPath, OpenResponse } from "./contract.ts";

export const openUsage: Usage = [["open", "Open Friction in your browser"]];

export const openCommand = Effect.fn(function* (settings: CliSettings, args: readonly string[]) {
  yield* readArguments(openUsage, () =>
    noMore("open", parseOptions(args, {}).positionals.slice(1)),
  );
  const response = yield* developerRequest(
    settings,
    openPath,
    { action: "open" },
    { failure: Schema.Never, explain: (failure) => failure },
  );
  const { name, ticket } = yield* readResponse(OpenResponse, response);
  const link = `http://${name}:${settings.port}/open?ticket=${ticket}`;
  yield* settings.openInBrowser(link);
  return lines([
    text`Opening Friction in your browser. If it doesn't open, use this link. It works once, in the next 5 minutes. Safari needs macOS 26 or later.`,
    text`  ${link}`,
  ]);
});
