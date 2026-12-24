import { defineConfig } from "@pandacss/dev";

import { friction, settings } from "./src/preset.ts";

export default defineConfig({
  ...settings,
  presets: [friction],
  preflight: true,
  include: ["./src/**/*.{ts,tsx}", "./.storybook/**/*.{ts,tsx}"],
  exclude: ["./src/**/*.test.ts"],
  outdir: "styled-system",
});
