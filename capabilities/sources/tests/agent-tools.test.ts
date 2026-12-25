import { Effect, Stream } from "effect";
import { beforeAll, expect, test } from "vite-plus/test";
import { WorkspaceRead } from "@friction/access";
import { sourceHandlers, sourceTools } from "../ai/index.ts";

type ToolName = keyof typeof sourceTools.tools;

const openTools = () => Effect.runPromise(sourceTools.pipe(Effect.provide(sourceHandlers)));
let tools: Awaited<ReturnType<typeof openTools>>;

beforeAll(async () => {
  tools = await openTools();
});

const denialFor = (caller: string, tool: ToolName) =>
  Effect.runPromise(
    tools.handle(tool, {}).pipe(
      Effect.flatMap(Stream.runDrain),
      Effect.provideService(WorkspaceRead, (action) => Effect.fail(`${caller} denied ${action}`)),
      Effect.flip,
    ),
  );

test.for([
  { tool: "list_sources", action: "sources.list" },
  { tool: "read_records", action: "sources.read" },
] as const)("each call to $tool asks its own caller for $action", async ({ tool, action }) => {
  expect(await denialFor("first", tool)).toBe(`first denied ${action}`);
  expect(await denialFor("second", tool)).toBe(`second denied ${action}`);
});
