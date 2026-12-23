import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join, relative } from "node:path";

import { loadCsf } from "storybook/internal/csf-tools";
import { describe, expect, test } from "vite-plus/test";

const root = join(import.meta.dirname, "..");
const screenshots = join(root, "screenshots");

// As the test runner names a screenshot after its story.
const fileName = (story: string) =>
  story
    .replace(/\s+/gu, "-")
    .replace(/[^\w-]+/gu, "")
    .replace(/-{2,}/gu, "-");

// A story's tags, its file's then its own, as Storybook combines them: each
// adds one, or with a !, such as "!dev", takes one away.
function combined(tags: readonly string[]): Set<string> {
  const all = new Set(["dev", "test"]);
  for (const tag of tags) {
    if (tag.startsWith("!")) all.delete(tag.slice(1));
    else all.add(tag);
  }
  return all;
}

// Whether a story takes screenshots, as .storybook/vitest.setup.ts decides:
// those kept off the sidebar, which only test behaviour, don't, unless
// tagged for their layout.
const screenshotted = (tags: ReadonlySet<string>) => tags.has("dev") || tags.has("screenshot");

// The stories of a stories file that take screenshots, by their screenshots' name.
function storiesIn(file: string): Set<string> {
  const csf = loadCsf(readFileSync(file, "utf8"), {
    fileName: file,
    makeTitle: (title) => title ?? file,
  }).parse();
  return new Set(
    csf.stories
      .filter(({ tags = [] }) => screenshotted(combined([...(csf.meta.tags ?? []), ...tags])))
      .map(({ name }) => fileName(name ?? "")),
  );
}

function baselines(directory: string): string[] {
  return readdirSync(directory, { recursive: true, encoding: "utf8" })
    .filter((path) => path.endsWith(".png"))
    .map((path) => join(directory, path));
}

// Whether a reference belongs to no story of the file it's kept under that
// takes screenshots.
const stories = new Map<string, Set<string>>();
function orphaned(path: string): boolean {
  const file = join(root, relative(screenshots, join(path, "..")));
  if (!existsSync(file)) return true;
  if (!stories.has(file)) stories.set(file, storiesIn(file));
  const story = basename(path).split(".")[0]!;
  return !stories.get(file)!.has(story);
}

describe("reference screenshots", () => {
  // A story renamed, deleted or left to test behaviour leaves its references
  // behind, which the test runner never reports, and on a file system that
  // ignores case, a reference differing only by case from its replacement
  // takes the same path.
  test("each belongs to a story that takes them", () => {
    const orphans = baselines(screenshots).filter(orphaned);
    expect(orphans.map((path) => relative(screenshots, path))).toEqual([]);
  });
});
