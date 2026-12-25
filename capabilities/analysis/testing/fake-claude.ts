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
  unrelated: Schema.optionalKey(Schema.String),
  temporary: Schema.String,
  temporaryFiles: Schema.Array(Schema.String),
});

type Reply = {
  events: readonly object[];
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
fs.writeFileSync(__dirname + "/invocation.json", JSON.stringify({
  cwd: process.cwd(),
  files: fs.readdirSync("."),
  args: process.argv.slice(2),
  prompt: fs.readFileSync(0, "utf8"),
  records: JSON.parse(fs.readFileSync("records.json", "utf8")),
  unrelated: process.env.UNRELATED_TEST_VARIABLE,
  temporary: process.env.TMPDIR,
  temporaryFiles: fs.readdirSync(process.env.TMPDIR),
}));
for (const event of reply.events) console.log(JSON.stringify(event));
process.stderr.write(reply.diagnostic);
process.exitCode = reply.exitCode;
`,
    { mode: 0o700 },
  );
  vi.stubEnv("PATH", dir.path);

  return {
    [Symbol.dispose]: () => dir[Symbol.dispose](),
    invocation: () =>
      Schema.decodeUnknownSync(Schema.fromJsonString(invocation))(
        readFileSync(join(dir.path, "invocation.json"), "utf8"),
      ),
  };
}
