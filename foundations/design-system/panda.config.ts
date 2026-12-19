import { defineConfig } from "@pandacss/dev";

import { cssVarRoot, friction } from "./src/preset.ts";

export default defineConfig({
  // Leave out Panda's default palette so only Friction's tokens exist.
  presets: ["@pandacss/preset-base", friction],
  preflight: true,
  cssVarRoot,
  include: ["./src/**/*.{ts,tsx}", "./.storybook/**/*.{ts,tsx}"],
  exclude: ["./src/**/*.test.ts"],
  outdir: "styled-system",
  strictTokens: true,
  strictPropertyValues: true,
  validation: "error",
  plugins: [
    {
      // Leave out the base preset's layout patterns, such as stack and
      // linkOverlay: Friction's own layout components take their place.
      name: "without-base-patterns",
      hooks: {
        "preset:resolved": ({ name, preset }) =>
          name === "@pandacss/preset-base" ? { ...preset, patterns: {} } : preset,
      },
    },
  ],
});
