import { Result } from "effect";
import { expect, test } from "vite-plus/test";
import { parseReadFilter } from "./read-filter.ts";

test("MCP citations reject positions that the CLI cannot represent exactly", () => {
  const ref = "src_0ea2a176-c725-43fc-9d79-eab51264b182.R9007199254740993";

  const refusal = Result.getOrThrow(Result.flip(parseReadFilter({ refs: [ref] })));

  expect(refusal.message).toMatch(/Record ref/);
});
