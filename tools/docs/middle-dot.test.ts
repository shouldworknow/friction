import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, test } from "vite-plus/test";

// Written as an escape, so this file passes the check it makes.
const middleDot = "\u00B7";

// Code has a lint rule for it; Markdown, such as docs and skills, has this.
test("Markdown says how things relate in words rather than with a middle dot", () => {
  const files = execFileSync("git", ["ls-files", "-z", "*.md"], { encoding: "utf8" })
    .split("\0")
    .filter(Boolean);
  const dotted = files.filter((file) => readFileSync(file, "utf8").includes(middleDot));
  expect(dotted).toEqual([]);
});
