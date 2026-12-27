import { mkdtempDisposableSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Schema } from "effect";
import { vi } from "vite-plus/test";

export function answered(analysis: object) {
  return { type: "result", subtype: "success", is_error: false, structured_output: analysis };
}

const invocation = Schema.Struct({
  cwd: Schema.String,
  files: Schema.Array(Schema.String),
  args: Schema.Array(Schema.String),
  prompt: Schema.String,
  records: Schema.Json,
  draft: Schema.optionalKey(Schema.Json),
  unrelated: Schema.optionalKey(Schema.String),
  home: Schema.optionalKey(Schema.String),
  temporary: Schema.String,
  temporaryFiles: Schema.Array(Schema.String),
  around: Schema.Array(Schema.String),
});

type Reply = {
  events: readonly object[];
  // What the session that checks a draft emits. It repeats the events unless given.
  verified?: readonly object[];
  ignoresPrompt?: boolean;
  exitCode?: number;
  diagnostic?: string;
};

// Exercise the real child process boundary while keeping model calls offline.
export function installClaude(reply: Reply) {
  const dir = mkdtempDisposableSync(join(tmpdir(), "claude-analyst-"));
  symlinkSync(process.execPath, join(dir.path, "node"));
  writeFileSync(
    join(dir.path, "reply.json"),
    JSON.stringify({ exitCode: 0, diagnostic: "", ...reply }),
  );
  writeFileSync(
    join(dir.path, "claude"),
    `#!/usr/bin/env node
const fs = require("node:fs");
const reply = JSON.parse(fs.readFileSync(__dirname + "/reply.json", "utf8"));
if (reply.ignoresPrompt) process.exit(reply.exitCode);
const verifying = fs.existsSync("draft.json");
const read = name => JSON.parse(fs.readFileSync(name, "utf8"));
fs.writeFileSync(__dirname + (verifying ? "/verification.json" : "/invocation.json"), JSON.stringify({
  cwd: process.cwd(),
  files: fs.readdirSync("."),
  args: process.argv.slice(2),
  prompt: fs.readFileSync(0, "utf8"),
  records: read("records.json"),
  draft: verifying ? read("draft.json") : undefined,
  unrelated: process.env.UNRELATED_TEST_VARIABLE,
  home: process.env.CLAUDE_CONFIG_DIR,
  temporary: process.env.TMPDIR,
  temporaryFiles: fs.readdirSync(process.env.TMPDIR),
  around: ["..", process.env.TMPDIR + "/.."].map(path => (fs.statSync(path).mode & 0o777).toString(8)),
}));
const events = verifying && reply.verified ? reply.verified : reply.events;
for (const event of events) console.log(JSON.stringify(event));
process.stderr.write(reply.diagnostic);
process.exitCode = reply.exitCode;
`,
    { mode: 0o700 },
  );
  vi.stubEnv("PATH", dir.path);

  const session = (file: string) =>
    Schema.decodeUnknownSync(Schema.fromJsonString(invocation))(
      readFileSync(join(dir.path, file), "utf8"),
    );

  // An Analysis takes two sessions: one drafts it and one checks the draft.
  return {
    [Symbol.dispose]: () => dir[Symbol.dispose](),
    invocation: () => session("invocation.json"),
    verification: () => session("verification.json"),
  };
}
