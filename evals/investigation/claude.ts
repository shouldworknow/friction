import { join } from "node:path";
import { Schema } from "effect";
import {
  readEvents,
  tokenVariable,
  usesMcp,
  type Condition,
  type Investigator,
} from "./investigator.ts";
import type { Workspace } from "./workspace.ts";

const model = "claude-sonnet-5-6";
const frictionPrefix = "mcp__friction__";
const frictionTools = ["list_sources", "read_records"] as const;
const searchTools = ["Read", "Grep", "Glob"];

// The repository holds the reviewer expectations, which an investigator must not read.
const repository = join(import.meta.dirname, "../..");

function shellSandbox(evidence: string) {
  return {
    sandbox: {
      enabled: true,
      failIfUnavailable: true,
      allowUnsandboxedCommands: false,
      filesystem: { denyRead: [repository], denyWrite: [evidence] },
    },
  };
}

function claudeArguments(condition: Condition, workspace: Workspace, directory: string) {
  const args = [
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
    "--tools",
    condition === "files" ? ["Bash", ...searchTools].join(",") : "",
  ];
  if (condition === "files") {
    // Every command may run because the sandbox confines it. Without one, Claude Code refuses to start.
    args.push("--settings", JSON.stringify(shellSandbox(directory)), "--allowed-tools", "Bash");
  }
  if (usesMcp(condition)) {
    // Claude Code expands the placeholder, which keeps the token out of the command line.
    const placeholder = ["${", tokenVariable, "}"].join("");
    const headers = { Authorization: `Bearer ${placeholder}` };
    const friction = { type: "http", url: workspace.url, headers };
    args.push(
      "--mcp-config",
      JSON.stringify({ mcpServers: { friction } }),
      "--allowed-tools",
      frictionTools.map((tool) => `${frictionPrefix}${tool}`).join(","),
    );
  }
  return args;
}

const completion = Schema.Struct({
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
const message = Schema.Struct({
  type: Schema.Literals(["assistant", "user"]),
  message: Schema.Struct({
    content: Schema.Array(
      Schema.StructWithRest(Schema.Struct({ type: Schema.String }), [
        Schema.Record(Schema.String, Schema.Json),
      ]),
    ),
  }),
});
const toolUse = Schema.Struct({
  type: Schema.Literal("tool_use"),
  id: Schema.String,
  name: Schema.String,
  input: Schema.Json,
});
const toolResult = Schema.Struct({
  type: Schema.Literal("tool_result"),
  tool_use_id: Schema.String,
  is_error: Schema.optionalKey(Schema.Boolean),
});
const command = Schema.Struct({ command: Schema.String });

function toolCall(condition: Condition, { name, input }: typeof toolUse.Type) {
  if (condition === "files" && name === "Bash" && Schema.is(command)(input)) {
    return { tool: "shell", arguments: { command: input.command } };
  }
  if (condition === "files" && searchTools.includes(name)) {
    return { tool: name.toLowerCase(), arguments: input };
  }
  const tool = frictionTools.find((candidate) => name === `${frictionPrefix}${candidate}`);
  if (usesMcp(condition) && tool) return { tool, arguments: input };
  throw new Error("Unexpected Claude tool.");
}

function readTrial(stdout: string, condition: Condition) {
  const events = readEvents(stdout);
  const { result, usage } = Schema.decodeUnknownSync(completion)(events.at(-1));
  const blocks = events.filter(Schema.is(message)).flatMap((event) => event.message.content);

  const failed = new Map<string, boolean>();
  for (const block of blocks) {
    if (Schema.is(toolResult)(block)) failed.set(block.tool_use_id, block.is_error === true);
  }
  const calls = [];
  for (const block of blocks) {
    if (!Schema.is(toolUse)(block)) continue;
    const call = toolCall(condition, block);
    const outcome = failed.get(block.id);
    if (outcome !== undefined) calls.push({ ...call, status: outcome ? "failed" : "completed" });
  }

  const cached = usage.cache_read_input_tokens;
  return {
    answer: result,
    usage: {
      input_tokens: usage.input_tokens + usage.cache_creation_input_tokens + cached,
      cached_input_tokens: cached,
      output_tokens: usage.output_tokens,
    },
    calls,
  };
}

export const claude: Investigator = {
  command: "claude",
  model,
  profileVariable: "CLAUDE_CONFIG_DIR",
  arguments: claudeArguments,
  readTrial,
};
