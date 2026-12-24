import { writeFileSync } from "node:fs";
import { Effect, Schema } from "effect";
import { requestImport } from "@friction/cli/testing";
import { transcript } from "./imports.ts";
import type { runtime } from "./mcp.ts";

type Server = Awaited<ReturnType<typeof runtime>>;
export async function save(server: Server, path: string, contents: string, name = "Harbor") {
  writeFileSync(path, contents);
  const send = (request: object) => Effect.runPromise(requestImport(server.settings, request));
  const preview = await send({ action: "preview", selection: { name }, transcript: { path } });
  const { previewId } = Schema.decodeUnknownSync(Schema.Struct({ previewId: Schema.String }))(
    preview,
  );
  const result = await send({ action: "confirm", previewId });
  return Schema.decodeUnknownSync(Schema.Struct({ sourceId: Schema.String }))(result).sourceId;
}

export async function grant(server: Server, name = "Harbor") {
  await server.run("workspace", "create", name);
  await server.run("access", "grant", "codex", "--workspace", name);
  return server.headers("--workspace", name);
}

export const completedCall = (
  server: string,
  tool: string,
  start: number,
  end: number,
  failed = false,
) =>
  JSON.stringify({
    type: "event_msg",
    payload: {
      turn_id: "turn-0",
      type: "item_completed",
      started_at_ms: start,
      completed_at_ms: end,
      item: {
        type: "McpToolCall",
        server,
        tool,
        arguments: { query: "private args" },
        status: "completed",
        result: { isError: failed, content: [{ type: "text", text: "private reply" }] },
      },
    },
  });

export function multiServer(lastActivity = 80) {
  const lines = transcript("private task").split("\n");
  lines.splice(
    2,
    0,
    completedCall("github", "private_issue", 20, 30),
    completedCall("harbor", "private_plan", 10, 40, true),
    completedCall("harbor", "private_plan", 50, 60),
    completedCall("harbor", "private_lookup", 70, lastActivity),
  );
  return lines.join("\n");
}
