import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempDisposableSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { expect, test } from "vite-plus/test";
import { z } from "zod";
import { affectsStories } from "./affected-stories.ts";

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
  expect(repository.changeAffectsStories()).toBe(true);
});

test("a change that no story depends on skips them", () => {
  const unrelated = ["app/main.ts", "docs/glossary.md", "tools/docs/docs.ts", "README.md"];
  using repository = repositoryWith(unrelated);
  for (const file of unrelated) repository.write(file, "changed");
  expect(repository.changeAffectsStories()).toBe(false);
});

test("moving a file out of the design system runs the stories", () => {
  using repository = repositoryWith(["foundations/design-system/src/format.ts"]);
  repository.move("foundations/design-system/src/format.ts", "capabilities/format.ts");
  expect(repository.changeAffectsStories()).toBe(true);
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

function repositoryWith(files: string[]) {
  const temporary = mkdtempDisposableSync(join(tmpdir(), "friction-affected-stories-"));
  const cwd = temporary.path;
  const git = (...args: string[]) => execFileSync("git", args, { cwd });
  const commit = () => {
    git("add", "--all");
    git("-c", "user.name=Test", "-c", "user.email=test@example.com", "commit", "--quiet", "-mTest");
  };
  const write = (file: string, contents: string) => {
    mkdirSync(dirname(join(cwd, file)), { recursive: true });
    writeFileSync(join(cwd, file), contents);
  };

  git("init", "--quiet");
  for (const file of files) write(file, `The original ${file}`);
  commit();

  return {
    write,
    move: (from: string, to: string) => {
      mkdirSync(dirname(join(cwd, to)), { recursive: true });
      renameSync(join(cwd, from), join(cwd, to));
    },
    changeAffectsStories: () => {
      commit();
      return affectsStories("HEAD^1", cwd);
    },
    [Symbol.dispose]: () => temporary.remove(),
  };
}
