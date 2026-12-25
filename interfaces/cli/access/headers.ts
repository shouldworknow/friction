import { Effect, Schema } from "effect";
import { parseOptions, type CliSettings } from "../commands.ts";
import { text } from "../output.ts";
import { workspaceSelection } from "../workspaces/client.ts";
import { chooseAction, noMore, readArguments, type Usage } from "../usage.ts";
import { clientName, requestAccess } from "./client.ts";
import { Headers } from "./contract.ts";

export const headersUsage: Usage = [
  [
    "mcp headers [--client <name>] [--workspace <name>]",
    "Supply private headers to MCP (default codex)",
  ],
];

function parse(args: readonly string[]) {
  const { positionals, values } = parseOptions(args, {
    client: { type: "string", default: "codex" },
    workspace: { type: "string" },
  });
  const [, given, ...extra] = positionals;
  chooseAction("mcp", given, ["headers"]);
  noMore("mcp headers", extra);
  return { client: clientName(values.client), name: values.workspace };
}

const requestHeaders = Effect.fn(function* (
  settings: CliSettings,
  cwd: string,
  { client, name }: ReturnType<typeof parse>,
) {
  const selection = yield* workspaceSelection(cwd, name);
  const response = yield* requestAccess(settings, { action: "headers", client, selection });
  const { headers } = yield* Schema.decodeUnknownEffect(Headers)(response);
  return text`${JSON.stringify(headers)}`;
});

export const headersCommand = Effect.fn(function* (
  settings: CliSettings,
  cwd: string,
  args: readonly string[],
) {
  const options = yield* readArguments(headersUsage, () => parse(args));
  return yield* requestHeaders(settings, cwd, options).pipe(Effect.orElseSucceed(() => text`{}`));
});
