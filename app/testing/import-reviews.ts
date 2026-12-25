import { writeFileSync } from "node:fs";
import { requestImport, Summary } from "@friction/cli/testing";
import { Effect, Schema } from "effect";
import { transcript } from "./imports.ts";
import { openCli } from "./source-commands.ts";

const Saved = Schema.Struct({ sourceId: Schema.String, added: Schema.Int });
const Reviewable = Schema.Struct({ previewId: Schema.String });

export async function openImports() {
  await using setup = new AsyncDisposableStack();
  const server = setup.use(await openCli());
  const opened = setup.move();
  const { settings } = server;
  const send = (body: object) => Effect.runPromise(requestImport(settings, body));

  async function createProject() {
    const project = await server.createProject();
    const { workspace, transcriptPath: path, answering } = project;

    const write = (contents: string) => writeFileSync(path, contents);
    const previewRequest = {
      action: "preview",
      type: "codex",
      selection: { name: workspace },
      transcript: { path },
    };

    async function preview(contents: string) {
      write(contents);
      return Schema.decodeUnknownSync(Summary)(await send(previewRequest));
    }

    async function review(contents: string) {
      const { previewId } = Schema.decodeUnknownSync(Reviewable)(await preview(contents));
      return {
        previewId,
        inspect: (offset = 0) => send({ action: "inspect", previewId, offset }),
        cancel: () => send({ action: "cancel", previewId }),
        confirm: async () =>
          Schema.decodeUnknownSync(Saved)(await send({ action: "confirm", previewId })),
      };
    }

    async function save(...requests: string[]) {
      const { confirm } = await review(transcript(...requests));
      return confirm();
    }

    async function importFrom(agent: "codex" | "claude", answers: string[], ...args: string[]) {
      const screens: string[] = [];
      const remaining = [...answers];
      const answer = (screen: string) => {
        screens.push(screen);
        const next = remaining.shift();
        if (next === undefined) throw new Error(`Unexpected prompt:\n${screen}`);
        return next;
      };
      const output = await answering(answer, "import", agent, path, ...args);
      return { output, screens };
    }

    return {
      ...project,
      write,
      previewRequest,
      preview,
      review,
      save,
      importFrom,
      importInTerminal: importFrom.bind(undefined, "codex"),
    };
  }

  return { settings, send, createProject, [Symbol.asyncDispose]: () => opened.disposeAsync() };
}

export function withToolCalls(contents: string, ...calls: object[]) {
  const lines = contents.split("\n");
  const events = calls.map((call) =>
    JSON.stringify({
      type: "event_msg",
      payload: {
        type: "item_completed",
        turn_id: "turn-0",
        item: { type: "McpToolCall", status: "completed", ...call },
      },
    }),
  );
  lines.splice(2, 0, ...events);
  return lines.join("\n");
}

export function interruptFirstTurn(contents: string) {
  const lines = contents.split("\n");
  lines[2] = JSON.stringify({
    type: "event_msg",
    payload: { type: "turn_aborted", turn_id: "turn-0" },
  });
  return lines.join("\n");
}
