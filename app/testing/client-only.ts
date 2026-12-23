import { registerHooks } from "node:module";

// Preload in a fresh CLI process so test imports cannot hide eager server dependencies.
const root = new URL("../../", import.meta.url).href;
registerHooks({
  load(url, context, next) {
    if (url.startsWith(root)) {
      const file = url.slice(root.length);
      if (
        file === "app/assembly/server.ts" ||
        file.startsWith("foundations/database/") ||
        (file.startsWith("interfaces/cli/") && file.endsWith("/server.ts")) ||
        (file.startsWith("capabilities/") && file.includes("/persistence/"))
      )
        throw new Error("CLI client loaded server code: " + file);
    }
    return next(url, context);
  },
});
