import { defineConfig } from "@pandacss/dev";

import { friction } from "./src/preset.ts";

export default defineConfig({
  // Leave out Panda's default palette so only Friction's tokens exist.
  presets: ["@pandacss/preset-base", friction],
  preflight: true,
  include: ["./src/**/*.{ts,tsx}", "./.storybook/**/*.{ts,tsx}"],
  exclude: ["./src/**/*.test.ts"],
  outdir: "styled-system",
  jsxFramework: "react",
  // Style through recipes and css(), not through props on components.
  jsxStyleProps: "none",
  strictTokens: true,
  strictPropertyValues: true,
  validation: "error",
});
