import { execFileSync } from "node:child_process";
import { chmodSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { text } from "node:stream/consumers";
import { Schema } from "effect";
import { vi } from "vite-plus/test";

type Agent = "claude" | "codex";

function installed(command: string) {
  try {
    return execFileSync("/bin/sh", ["-c", `command -v ${command}`], { encoding: "utf8" }).trim();
  } catch {
    return undefined;
  }
}

/** Where each coding agent is installed, if it and what its sandbox needs are. */
export const programs = {
  claude:
    process.platform !== "linux" || (installed("bwrap") && installed("socat"))
      ? installed("claude")
      : undefined,
  codex: installed("codex"),
};

const analysis = { findings: [] };

type Event = readonly [type: string, data: object];
/** What the model asks the agent to do next, given the outputs that the agent has sent back. */
type Turn = { outputs: string[]; events: Event[] };

const usage = { input_tokens: 1, output_tokens: 1, total_tokens: 2 };

const CodexRequest = Schema.fromJsonString(
  Schema.Struct({
    input: Schema.Array(
      Schema.Struct({ type: Schema.String, output: Schema.optional(Schema.Json) }),
    ),
  }),
);

// Codex offers its shell to a script, which returns what the command printed.
function codexTurn(body: string, command: string): Turn {
  const { input } = Schema.decodeUnknownSync(CodexRequest)(body);
  const outputs = input.flatMap(({ output }) =>
    output === undefined ? [] : [JSON.stringify(output)],
  );
  const shell = `text(JSON.stringify(await tools.exec_command({ cmd: ${JSON.stringify(command)} })))`;
  const item = outputs.length
    ? {
        type: "message",
        role: "assistant",
        id: "answer",
        content: [{ type: "output_text", text: JSON.stringify(analysis) }],
      }
    : {
        type: "custom_tool_call",
        id: "shell",
        call_id: "shell",
        name: "exec",
        namespace: "functions",
        input: shell,
      };
  return {
    outputs,
    events: [
      ["response.created", { response: { id: "response" } }],
      ["response.output_item.done", { item }],
      ["response.completed", { response: { id: "response", usage } }],
    ],
  };
}

const ClaudeRequest = Schema.fromJsonString(
  Schema.Struct({
    model: Schema.String,
    messages: Schema.Array(
      Schema.Struct({
        content: Schema.Union([
          Schema.String,
          Schema.Array(
            Schema.Struct({ type: Schema.String, content: Schema.optional(Schema.Json) }),
          ),
        ]),
      }),
    ),
  }),
);

// Claude Code takes the answer through a tool of its own.
function claudeTurn(body: string, command: string): Turn {
  const { model, messages } = Schema.decodeUnknownSync(ClaudeRequest)(body);
  const outputs = messages
    .flatMap(({ content }) => (typeof content === "string" ? [] : content))
    .filter(({ type }) => type === "tool_result")
    .map(({ content }) => JSON.stringify(content));
  const [name, input] = outputs.length
    ? ["StructuredOutput", analysis]
    : ["Bash", { command, description: "Look around" }];
  const message = { id: "message", type: "message", role: "assistant", model, content: [], usage };
  const call = { type: "tool_use", id: `call_${outputs.length}`, name, input: {} };
  const delta = { type: "input_json_delta", partial_json: JSON.stringify(input) };
  return {
    outputs,
    events: [
      ["message_start", { message }],
      ["content_block_start", { index: 0, content_block: call }],
      ["content_block_delta", { index: 0, delta }],
      ["content_block_stop", { index: 0 }],
      ["message_delta", { delta: { stop_reason: "tool_use" }, usage }],
      ["message_stop", {}],
    ],
  };
}

const turns = { claude: claudeTurn, codex: codexTurn };

const environment = {
  claude: (url: string) => [
    `ANTHROPIC_BASE_URL=${url}`,
    "ANTHROPIC_API_KEY=not-a-key",
    "CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1",
  ],
  codex: () => ["MODEL_KEY=not-a-key"],
};

const provider = (url: string) =>
  `{name="local",base_url="${url}/v1",wire_api="responses",env_key="MODEL_KEY",requires_openai_auth=false}`;

const options = {
  claude: () => "",
  codex: (url: string) => `-c 'model_provider="local"' -c 'model_providers.local=${provider(url)}'`,
};

/**
 * Puts a coding agent, by default the installed one, on the PATH with only its model replaced. In each session, that
 * model asks for one command in the agent's shell and then gives an empty answer, so no allowance
 * is spent. Returns what the commands printed.
 */
export async function installRealAnalyst(agent: Agent, command: string, program = programs[agent]) {
  await using setup = new AsyncDisposableStack();
  const outputs: string[] = [];

  async function answer(request: IncomingMessage, response: ServerResponse) {
    const body = await text(request);
    const isTurn = /\/(?:messages|responses)(?:\?|$)/.test(request.url ?? "");
    if (request.method !== "POST" || !isTurn) {
      response.writeHead(200, { "content-type": "application/json" }).end("{}");
      return;
    }
    const turn = turns[agent](body, command);
    outputs.push(...turn.outputs);
    response.writeHead(200, { "content-type": "text/event-stream" });
    for (const [type, data] of turn.events)
      response.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
    response.end();
  }

  const model = createServer((request, response) => void answer(request, response));
  await new Promise<void>((resolve) => model.listen(0, "127.0.0.1", resolve));
  setup.defer(() => {
    model.closeAllConnections();
    model.close();
  });
  const address = model.address();
  const port = typeof address === "object" ? address?.port : undefined;
  const url = `http://127.0.0.1:${port}`;

  const bin = setup.use(mkdtempDisposableSync(join(tmpdir(), "real-analyst-")));
  const wrapper = join(bin.path, agent);
  const start = `exec env ${environment[agent](url).join(" ")} '${program}'`;
  writeFileSync(
    wrapper,
    `#!/bin/sh\n[ "$1" = --version ] && ${start} --version\nfirst=$1; shift\n${start} "$first" ${options[agent](url)} "$@"\n`,
  );
  chmodSync(wrapper, 0o700);
  vi.stubEnv("PATH", `${bin.path}:${process.env["PATH"]}`);

  const opened = setup.move();
  return { outputs, [Symbol.asyncDispose]: () => opened.disposeAsync() };
}
