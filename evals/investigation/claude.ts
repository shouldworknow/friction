import { join } from "node:path";
import { Schema } from "effect";
import { usesMcp, type Condition } from "./conditions.ts";
import { readEvents, tokenVariable, type Investigator } from "./investigator.ts";
import type { Workspace } from "./workspace.ts";

const model = "claude-sonnet-5-6";

const sharedOptions = [
  "--print",
  "--model",
  model,
  "--effort",
  "low",
  "--restricted",
  "--strict-mcp-config",
  "--no-session-persistence",
  "--disable-slash-commands",
  "--permission-prompts",
  "none",
  "--output-format",
  "stream-json",
  "--verbose",
];

const searchTools = ["Read", "Grep", "Glob"];
const frictionTools = ["list_sources", "read_records"] as const;
const mcpName = (tool: string) => `mcp__friction__${tool}`;

function frictionServer(url: string) {
  // Claude Code expands the placeholder, which keeps the token out of the command line.
  const headers = { Authorization: `Bearer \${${tokenVariable}}` };
  const mcpServers = { friction: { type: "http", url, headers } };
  return [
    "--mcp-config",
    JSON.stringify({ mcpServers }),
    "--allowed-tools",
    frictionTools.map(mcpName).join(","),
  ];
}

// The repository holds the reviewer expectations, which an investigator must not read.
const repository = join(import.meta.dirname, "../..");

function sandboxedShell(evidenceDir: string) {
  const sandbox = {
    enabled: true,
    failIfUnavailable: true,
    allowUnsandboxedCommands: false,
    filesystem: { denyRead: [repository], denyWrite: [evidenceDir] },
  };
  // Every command may run because the sandbox confines it. Without one, Claude Code refuses to start.
  return ["--settings", JSON.stringify({ sandbox }), "--allowed-tools", "Bash"];
}

function claudeArguments(condition: Condition, { url }: Workspace, evidenceDir: string) {
  const builtInTools = condition === "files" ? ["Bash", ...searchTools] : [];
  return [
    ...sharedOptions,
    "--tools",
    builtInTools.join(","),
    ...(condition === "files" ? sandboxedShell(evidenceDir) : []),
    ...(usesMcp(condition) ? frictionServer(url) : []),
  ];
}

const Completed = Schema.Struct({
  type: Schema.Literal("result"),
  subtype: Schema.Literal("success"),
  is_error: Schema.Literal(false),
  result: Schema.String.check(Schema.isPattern(/\S/)),
  usage: Schema.Struct({
    input_tokens: Schema.Int,
    cache_creation_input_tokens: Schema.Int,
    cache_read_input_tokens: Schema.Int,
    output_tokens: Schema.Int,
  }),
});

const Message = Schema.Struct({
  type: Schema.Literals(["assistant", "user"]),
  message: Schema.Struct({
    content: Schema.Array(
      Schema.StructWithRest(Schema.Struct({ type: Schema.String }), [
        Schema.Record(Schema.String, Schema.Json),
      ]),
    ),
  }),
});

const ToolUse = Schema.Struct({
  type: Schema.Literal("tool_use"),
  id: Schema.String,
  name: Schema.String,
  input: Schema.Json,
});

const ToolResult = Schema.Struct({
  type: Schema.Literal("tool_result"),
  tool_use_id: Schema.String,
  is_error: Schema.optionalKey(Schema.Boolean),
});

const ShellInput = Schema.Struct({ command: Schema.String });

function readTrial(stdout: string, condition: Condition) {
  const events = readEvents(stdout);
  const { result, usage } = Schema.decodeUnknownSync(Completed)(events.at(-1));
  const blocks = events.filter(Schema.is(Message)).flatMap(({ message }) => message.content);
  return {
    answer: result,
    usage: tokenUsage(usage),
    calls: completedCalls(blocks, condition),
  };
}

function tokenUsage(usage: (typeof Completed.Type)["usage"]) {
  const { input_tokens, cache_creation_input_tokens, cache_read_input_tokens, output_tokens } =
    usage;
  return {
    input_tokens: input_tokens + cache_creation_input_tokens + cache_read_input_tokens,
    cached_input_tokens: cache_read_input_tokens,
    output_tokens,
  };
}

function completedCalls(blocks: readonly unknown[], condition: Condition) {
  const results = new Map(
    blocks.filter(Schema.is(ToolResult)).map((result) => [result.tool_use_id, result]),
  );
  const calls = [];
  for (const use of blocks.filter(Schema.is(ToolUse))) {
    const call = allowedCall(use, condition);
    const result = results.get(use.id);
    if (result) calls.push({ ...call, status: result.is_error ? "failed" : "completed" });
  }
  return calls;
}

function allowedCall({ name, input }: typeof ToolUse.Type, condition: Condition) {
  if (condition === "files" && name === "Bash" && Schema.is(ShellInput)(input)) {
    return { tool: "shell", arguments: { command: input.command } };
  }
  if (condition === "files" && searchTools.includes(name)) {
    return { tool: name.toLowerCase(), arguments: input };
  }
  const frictionTool = frictionTools.find((tool) => name === mcpName(tool));
  if (usesMcp(condition) && frictionTool) return { tool: frictionTool, arguments: input };
  throw new Error("Unexpected Claude tool.");
}

export const claude: Investigator = {
  command: "claude",
  model,
  profileVariable: "CLAUDE_CONFIG_DIR",
  arguments: claudeArguments,
  readTrial,
};
