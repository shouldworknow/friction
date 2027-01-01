import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { expect, test } from "vite-plus/test";
import { createBuilder, type Plugin } from "vite-plus";
import { madeFrom } from "./build.ts";

const root = join(import.meta.dirname, "../..");
// Panda generates this from the design system's source.
const generated = join(root, "foundations/design-system/styled-system");

const isWithin = (path: string, directory: string) =>
  path === directory || path.startsWith(`${directory}${sep}`);
const isOurs = (path: string) =>
  isWithin(path, root) && !path.includes("/node_modules/") && !isWithin(path, generated);

/** Every file of ours that the pages are bundled from. */
async function bundled() {
  using output = mkdtempDisposableSync(join(tmpdir(), "friction-pages-"));
  const modules = new Set<string>();
  const noteModules: Plugin = {
    name: "note-modules",
    generateBundle() {
      for (const id of this.getModuleIds()) modules.add(id.split("?")[0] ?? "");
    },
  };
  const builder = await createBuilder({
    root: import.meta.dirname,
    configFile: join(import.meta.dirname, "vite.config.ts"),
    logLevel: "error",
    build: { outDir: output.path },
    plugins: [noteModules],
  });
  await builder.buildApp();
  return [...modules].filter(isOurs);
}

test("a change to any file that the pages bundle has them built again", async () => {
  const files = await bundled();

  expect(files).toContain(join(import.meta.dirname, "src/router.tsx"));
  expect(files.filter((file) => !madeFrom.some((source) => isWithin(file, source)))).toEqual([]);
}, 60_000);
