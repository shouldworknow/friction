import { Effect, Stream } from "effect";
import { expect, test } from "vite-plus/test";
import { WorkspaceRead } from "@friction/access";
import { sourceHandlers, sourceTools } from "../ai/index.ts";

test("each tool requests its own authorization from the current caller", async () => {
  const handlers = await Effect.runPromise(sourceTools.pipe(Effect.provide(sourceHandlers)));
  for (const [name, expected] of [
    ["list_sources", "sources.list"],
    ["read_records", "sources.read"],
  ] as const) {
    for (const caller of ["first", "second"]) {
      const denial = await Effect.runPromise(
        handlers.handle(name, {}).pipe(
          Effect.flatMap(Stream.runDrain),
          Effect.provideService(WorkspaceRead, (action) =>
            Effect.fail(caller + " denied " + action),
          ),
          Effect.flip,
        ),
      );
      expect(denial).toBe(caller + " denied " + expected);
    }
  }
});
