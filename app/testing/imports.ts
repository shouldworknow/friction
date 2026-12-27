import { join } from "node:path";
import { Effect } from "effect";
import { execute } from "@friction/cli";
import { start } from "../assembly/server.ts";
import { assembleCli } from "../assembly/cli.ts";
import { requestImport } from "@friction/cli/testing";

const { cliSettings } = assembleCli(join(import.meta.dirname, "../entrypoints"));

export const sessionId = "0ea2a176-c725-43fc-9d79-eab51264b182";
export function transcript(...requests: string[]) {
  const events: unknown[] = [{ type: "session_meta", payload: { id: sessionId } }];
  for (const [index, text] of requests.entries()) {
    const turn_id = `turn-${index}`;
    events.push(
      {
        type: "event_msg",
        payload: {
          type: "item_completed",
          turn_id,
          item: { type: "UserMessage", content: [{ type: "text", text }] },
        },
      },
      {
        type: "event_msg",
        payload: { type: "task_complete", turn_id, last_agent_message: "Done" },
      },
    );
  }
  return events.map((entry) => JSON.stringify(entry)).join("\n");
}

export function importRuntime(root: string, dev = false) {
  return Effect.gen(function* () {
    const { url } = yield* start(root, 0, dev);
    const settings = cliSettings(root, Number(url.port), dev);
    const cli = (...args: string[]) => execute(settings, root, args);
    const send = (request: object) => requestImport(settings, request);
    const path = join(root, "session.jsonl");
    const preview = () =>
      send({
        action: "preview",
        type: "codex",
        selection: { name: "Harbor" },
        transcript: { path },
      });
    return { cli, send, preview, path };
  });
}

/** The transcript of a second session, which makes a Source of its own. */
export const anotherTranscript = (...requests: string[]) =>
  transcript(...requests).replaceAll(sessionId, "7c1f0c7e-5b0a-4c56-9a9d-3f0f6f0f2b11");
