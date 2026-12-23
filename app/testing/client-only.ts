import { registerHooks } from "node:module";
import { matchesGlob } from "node:path";

// Preload in a fresh CLI process so test imports cannot hide eager server dependencies.
const root = new URL("../../", import.meta.url).href;
const serverModules = [
  "app/assembly/server.ts",
  "foundations/database/**",
  "interfaces/cli/**/server.ts",
  "interfaces/mcp/**",
  "capabilities/**/persistence/**",
];
registerHooks({
  load(url, context, next) {
    if (url.startsWith(root)) {
      const file = url.slice(root.length);
      if (serverModules.some((pattern) => matchesGlob(file, pattern)))
        throw new Error("CLI client loaded server code: " + file);
    }
    return next(url, context);
  },
});
