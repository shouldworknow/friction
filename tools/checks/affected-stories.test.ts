import { readFileSync } from "node:fs";
import { expect, test } from "vite-plus/test";
import { z } from "zod";
import { affectsStories } from "./affected-stories.ts";
import { repositoryWith } from "./testing.ts";

test.each([
  "foundations/design-system/src/components/button/Button.tsx",
  "foundations/design-system/.storybook/preview.tsx",
  "tools/reference-browser/reference-browser.ts",
  ".github/workflows/verify.yml",
  "pnpm-lock.yaml",
  "vite.config.ts",
  ".node-version",
])("a change to %s runs the stories", (file) => {
  using repository = repositoryWith([file, "app/main.ts"]);
  repository.write("app/main.ts", "changed");
  repository.write(file, "changed");
  repository.commit();
  expect(affectsStories("HEAD^1", repository.path)).toBe(true);
});

test("a change that no story depends on skips them", () => {
  const unrelated = ["app/main.ts", "docs/glossary.md", "tools/docs/docs.ts", "README.md"];
  using repository = repositoryWith(unrelated);
  for (const file of unrelated) repository.write(file, "changed");
  repository.commit();
  expect(affectsStories("HEAD^1", repository.path)).toBe(false);
});

test.each([
  ["an edit", "foundations/design-system/src/format.ts"],
  ["a new file", "foundations/design-system/src/new.ts"],
])("%s that isn't committed yet runs the stories", (_, file) => {
  using repository = repositoryWith(["foundations/design-system/src/format.ts"]);
  repository.write(file, "changed");
  expect(affectsStories("HEAD", repository.path)).toBe(true);
});

test("moving a file out of the design system runs the stories", () => {
  using repository = repositoryWith(["foundations/design-system/src/format.ts"]);
  repository.move("foundations/design-system/src/format.ts", "capabilities/format.ts");
  repository.commit();
  expect(affectsStories("HEAD^1", repository.path)).toBe(true);
});

// Otherwise a change to that package could change a story without running it.
test("the design system depends on no other package in the workspace", () => {
  const versions = z.record(z.string(), z.string()).default({});
  const { dependencies, devDependencies, peerDependencies } = z
    .object({ dependencies: versions, devDependencies: versions, peerDependencies: versions })
    .parse(JSON.parse(readFileSync("foundations/design-system/package.json", "utf8")));
  const all = Object.entries({ ...dependencies, ...devDependencies, ...peerDependencies });
  expect(all.filter(([, version]) => version.startsWith("workspace:"))).toEqual([]);
});
