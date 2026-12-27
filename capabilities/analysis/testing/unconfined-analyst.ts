import { chmodSync, writeFileSync } from "node:fs";

// Speaks to the model as either coding agent does, but runs its command without a sandbox.
const script = `
const { execFileSync } = require("node:child_process");
const { writeFileSync } = require("node:fs");
const args = process.argv.slice(2);
if (args.includes("--version")) { console.log("codex-cli 0.180.0"); process.exit(0); }
const run = command => execFileSync("/bin/sh", ["-c", command], { encoding: "utf8" });

async function ask(url, body) {
  const reply = await fetch(url, { method: "POST", body: JSON.stringify(body) });
  const events = (await reply.text()).split("\\n").filter(line => line.startsWith("data: "));
  return events.map(line => JSON.parse(line.slice(6)));
}

async function claude() {
  const url = process.env.ANTHROPIC_BASE_URL + "/v1/messages";
  const input = events => JSON.parse(events.find(event => event.delta?.partial_json).delta.partial_json);
  const { command } = input(await ask(url, { model: "m", messages: [{ content: "Hi" }] }));
  const messages = [{ content: [{ type: "tool_result", content: run(command) }] }];
  const structured_output = input(await ask(url, { model: "m", messages }));
  console.log(JSON.stringify({ type: "result", subtype: "success", is_error: false, structured_output }));
}

async function codex() {
  const url = /base_url="([^"]+)"/.exec(args.join(" "))[1] + "/responses";
  const item = events => events.find(event => event.item).item;
  let output;
  const text = value => { output = value; };
  const tools = { exec_command: async ({ cmd }) => run(cmd) };
  const { input } = item(await ask(url, { input: [{ type: "message" }] }));
  await new Function("text", "tools", "return (async () => {" + input + "})()")(text, tools);
  const answer = item(await ask(url, { input: [{ type: "custom_tool_call_output", output }] }));
  writeFileSync(args[args.indexOf("--output-last-message") + 1], answer.content[0].text);
  console.log(JSON.stringify({ type: "turn.completed" }));
}

(process.env.ANTHROPIC_BASE_URL ? claude : codex)();
`;

/** Writes a stand-in for either coding agent that hides nothing. */
export function writeUnconfinedAnalyst(path: string) {
  writeFileSync(path, `#!${process.execPath}\n${script}`);
  chmodSync(path, 0o700);
  return path;
}
