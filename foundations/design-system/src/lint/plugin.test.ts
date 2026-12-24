import { readFileSync } from "node:fs";
import { expect, test } from "vite-plus/test";
import plugin from "./plugin.ts";

// The workspace's lint configuration names the rules it turns on by the plugin's name.
const configured = [
  ...readFileSync(new URL("../../../../vite.config.ts", import.meta.url), "utf8").matchAll(
    /"design-system\/([a-z-]+)"/gu,
  ),
].map(([, rule]) => rule);

test("offers every rule the workspace's lint configuration turns on", () => {
  expect(plugin.meta?.name).toBe("design-system");
  expect(configured.length).toBeGreaterThan(0);
  expect(new Set(configured)).toEqual(new Set(Object.keys(plugin.rules)));
});
