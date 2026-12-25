import { registerHooks } from "node:module";

const serverModules: Array<(file: string) => boolean> = [
  (file) => file === "app/assembly/server.ts",
  (file) => file.startsWith("foundations/database/"),
  (file) => file.startsWith("interfaces/cli/") && file.endsWith("/server.ts"),
  (file) => file.startsWith("interfaces/mcp/"),
  // Like every other core/, Ingestion's only holds types and rules that the CLI can share.
  (file) => /^capabilities\/ingestion\/(?!core\/)/.test(file),
  (file) => file.startsWith("capabilities/") && file.includes("/persistence/"),
];

// Preload in a fresh CLI process so test imports cannot hide eager server dependencies.
const root = new URL("../../", import.meta.url).href;
registerHooks({
  load(url, context, next) {
    if (url.startsWith(root)) {
      const file = url.slice(root.length);
      if (serverModules.some((matches) => matches(file)))
        throw new Error(`CLI client loaded server code: ${file}`);
    }
    return next(url, context);
  },
});
