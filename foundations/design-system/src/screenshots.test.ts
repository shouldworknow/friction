import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join, relative } from "node:path";

import { loadCsf } from "storybook/internal/csf-tools";
import { describe, expect, test } from "vite-plus/test";

const root = join(import.meta.dirname, "..");
const screenshots = join(root, "screenshots");

const screenshotName = (story: string) =>
  story
    .replace(/\s+/gu, "-")
    .replace(/[^\w-]+/gu, "")
    .replace(/-{2,}/gu, "-");

function combinedTags(tags: readonly string[]): Set<string> {
  const all = new Set(["dev", "test"]);
  for (const tag of tags) {
    if (tag.startsWith("!")) all.delete(tag.slice(1));
    else all.add(tag);
  }
  return all;
}

// As .storybook/vitest.setup.ts decides.
const screenshotted = (tags: ReadonlySet<string>) => tags.has("dev") || tags.has("screenshot");

function storiesIn(file: string): Set<string> {
  const csf = loadCsf(readFileSync(file, "utf8"), {
    fileName: file,
    makeTitle: (title) => title,
  }).parse();
  return new Set(
    csf.stories
      .filter(({ tags = [] }) => screenshotted(combinedTags([...(csf.meta.tags ?? []), ...tags])))
      .map(({ name }) => screenshotName(name ?? "")),
  );
}

function baselines(directory: string): string[] {
  return readdirSync(directory, { recursive: true, encoding: "utf8" })
    .filter((path) => path.endsWith(".png"))
    .map((path) => join(directory, path));
}

const stories = new Map<string, Set<string>>();
function orphaned(path: string): boolean {
  const file = join(root, relative(screenshots, join(path, "..")));
  if (!existsSync(file)) return true;
  const known = stories.get(file) ?? storiesIn(file);
  stories.set(file, known);
  return !known.has(basename(path).split(".")[0] ?? "");
}

describe("reference screenshots", () => {
  // The test runner never reports a reference whose story was renamed or deleted.
  test("each belongs to a story that takes them", () => {
    const orphans = baselines(screenshots).filter(orphaned);
    expect(orphans.map((path) => relative(screenshots, path))).toEqual([]);
  });
});
