import { expect, test } from "vite-plus/test";
import { friction } from "./preset.ts";
import { colors } from "./tokens/colors.ts";
import { semanticColors } from "./tokens/semantic-colors.ts";

test("uses the primitive and semantic colors", () => {
  expect(friction).toMatchObject({
    theme: { tokens: { colors }, semanticTokens: { colors: semanticColors } },
  });
});
