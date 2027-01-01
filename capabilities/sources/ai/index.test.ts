import { Effect, Stream } from "effect";
import { beforeAll, expect, test } from "vite-plus/test";
import { Advice, WorkspaceRead } from "@friction/access";
import { sourceHandlers, sourceTools } from "./index.ts";

type ToolName = keyof typeof sourceTools.tools;

const openTools = () => Effect.runPromise(sourceTools.pipe(Effect.provide(sourceHandlers)));
let tools: Awaited<ReturnType<typeof openTools>>;

beforeAll(async () => {
  tools = await openTools();
});

const denialFor = (caller: string, tool: ToolName, filter = {}) =>
  Effect.runPromise(
    tools.handle(tool, filter).pipe(
      Effect.flatMap(Stream.runDrain),
      Effect.provideService(WorkspaceRead, () =>
        Effect.fail(new Advice({ message: `${caller} denied` })),
      ),
      Effect.flip,
    ),
  );

test.for(["list_sources", "read_records"] as const)(
  "each call to %s asks for its own caller",
  async (tool) => {
    expect(await denialFor("first", tool)).toMatchObject({ message: "first denied" });
    expect(await denialFor("second", tool)).toMatchObject({ message: "second denied" });
  },
);

test.for([
  { tool: "list_sources", filter: { from: "yesterday" } },
  { tool: "read_records", filter: { contentOffset: 1 } },
] as const)(
  "a caller without access isn't told what is wrong with its $tool filter",
  async ({ tool, filter }) => {
    const { message } = await denialFor("stranger", tool, filter);

    expect(message).toBe("stranger denied");
  },
);
