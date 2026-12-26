import { fileURLToPath } from "node:url";
import panda from "@pandacss/dev/postcss";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

const designSystem = fileURLToPath(new URL("../../foundations/design-system", import.meta.url));

export default defineConfig(({ command }) => ({
  root: import.meta.dirname,
  css: { postcss: { plugins: [panda({ cwd: designSystem })] } },
  // One bundle starts faster and always runs React as built for production.
  ssr: command === "build" ? { noExternal: true } : {},
  plugins: [tanstackStart(), react()],
}));
