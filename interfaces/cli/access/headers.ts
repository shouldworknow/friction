import { ClientName } from "@friction/access/core";
import { Effect, Schema } from "effect";
import { parseOptions, type CliSettings } from "../commands.ts";
import { text } from "../output.ts";
import { workspaceSelection } from "../workspaces/client.ts";
import { requestAccess } from "./client.ts";
import { Headers } from "./contract.ts";

const parseCommand = Schema.decodeUnknownSync(
  Schema.Tuple([Schema.Literal("mcp"), Schema.Literal("headers")]),
);

function parse(args: readonly string[]) {
  const { positionals, values } = parseOptions(args, {
    client: { type: "string", default: "codex" },
    workspace: { type: "string" },
  });
  parseCommand(positionals);
  return { client: Schema.decodeUnknownSync(ClientName)(values.client), name: values.workspace };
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
  usage: string,
) {
  const options = yield* Effect.try({ try: () => parse(args), catch: () => usage });
  return yield* requestHeaders(settings, cwd, options).pipe(Effect.orElseSucceed(() => text`{}`));
});
