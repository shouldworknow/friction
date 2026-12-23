import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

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

// The stories a stories file holds, by the name of their screenshots.
function storiesIn(file: string): Set<string> {
  const csf = loadCsf(readFileSync(file, "utf8"), {
    fileName: file,
    makeTitle: (title) => title ?? file,
  }).parse();
  return new Set(csf.stories.map(({ name }) => fileName(name ?? "")));
}

function baselines(directory: string): string[] {
  return readdirSync(directory, { recursive: true, encoding: "utf8" })
    .filter((path) => path.endsWith(".png"))
    .map((path) => join(directory, path));
}

// Whether a reference belongs to no story of the file it's kept under.
const stories = new Map<string, Set<string>>();
function orphaned(path: string): boolean {
  const file = join(root, relative(screenshots, join(path, "..")));
  if (!existsSync(file)) return true;
  if (!stories.has(file)) stories.set(file, storiesIn(file));
  const story = path.slice(path.lastIndexOf("/") + 1).split(".")[0]!;
  return !stories.get(file)!.has(story);
}

describe("reference screenshots", () => {
  // A story renamed or deleted leaves its references behind, which the test
  // runner never reports, and on a file system that ignores case, a reference
  // differing only by case from its replacement takes the same path.
  test("each belongs to a story", () => {
    const orphans = baselines(screenshots).filter(orphaned);
    expect(orphans.map((path) => relative(screenshots, path))).toEqual([]);
  });
});
