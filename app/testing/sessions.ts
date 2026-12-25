import { writeFileSync } from "node:fs";
import { Effect, Schema } from "effect";
import { requestImport, Saved, Summary } from "@friction/cli/testing";
import { transcript } from "./imports.ts";
import type { runtime } from "./mcp.ts";

type Server = Awaited<ReturnType<typeof runtime>>;
export async function preview(server: Server, path: string, contents: string, name = "Harbor") {
  writeFileSync(path, contents);
  const send = (request: object) => Effect.runPromise(requestImport(server.settings, request));
  const summary = await send({
    action: "preview",
    type: "codex",
    selection: { name },
    transcript: { path },
  });
  const { previewId } = Schema.decodeUnknownSync(Summary)(summary);
  return {
    summary,
    inspect: () => send({ action: "inspect", previewId, offset: 0 }),
    confirm: () => send({ action: "confirm", previewId }),
  };
}

export async function save(...session: Parameters<typeof preview>) {
  const { confirm } = await preview(...session);
  return Schema.decodeUnknownSync(Saved)(await confirm()).sourceId;
}

export async function grant(server: Server, name = "Harbor") {
  await server.run("workspace", "create", name);
  await server.run("access", "grant", "codex", "--workspace", name);
  return server.headers("--workspace", name);
}

type Call = { server: string; tool: string; start: number; end: number; failed?: boolean };

export const completedCall = ({ server, tool, start, end, failed = false }: Call) =>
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
    completedCall({ server: "github", tool: "private_issue", start: 20, end: 30 }),
    completedCall({ server: "harbor", tool: "private_plan", start: 10, end: 40, failed: true }),
    completedCall({ server: "harbor", tool: "private_plan", start: 50, end: 60 }),
    completedCall({ server: "harbor", tool: "private_lookup", start: 70, end: lastActivity }),
  );
  return lines.join("\n");
}
