import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempDisposableSync,
  renameSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { expect, test } from "vite-plus/test";
import { checkRepositoryDocs, formatDocIssues } from "./docs.ts";

function check(files: Record<string, string>) {
  using repo = mkdtempDisposableSync(join(tmpdir(), "friction-docs-"));
  execFileSync("git", ["init", "--quiet"], { cwd: repo.path });
  for (const [file, content] of Object.entries(files)) {
    const path = join(repo.path, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
  return checkRepositoryDocs(repo.path);
}

test("accepts valid links, anchors, duplicate headings, reachability and observations", () => {
  const issues = check({
    "README.md": [
      "# Friction",
      "See [start](docs/a.md#section-1), [external](https://example.com), [another host](//example.com/a), [mail](mailto:test@example.com) and [dir](docs/).",
      'Also [titled](docs/a.md "Guide"), [angle](<docs/a.md>), [query](docs/a.md?plain=1) and `[code](missing.md)`.',
      "```md",
      "[ignored](does-not-exist.md)",
      "# Not a heading",
      "```",
    ].join("\n"),
    "AGENTS.md": "Read [B](docs/b.md) and [obs](.agents/observations/2026-12-19-example.md).",
    "docs/a.md": [
      "# A",
      "## Section",
      "## Section",
      "See [local](#section-1), [next](b.md), [link heading](#hello-world) and [code](#backtick).",
      "## [Hello](https://example.com) World!",
      "## `Backtick`",
    ].join("\n"),
    "docs/b.md": "# B\nSee [entry](../README.md) and [self](#b).",
    ".agents/observations/2026-12-19-example.md": "# Observation\nValid.",
  });

  expect(issues).toEqual([]);
});

test("reports each line that joins things with a middle dot", () => {
  const issues = check({
    "README.md": "# Friction\nRuns \u00B7 Findings\n",
    "AGENTS.md": "# Agents\n",
  });

  expect(formatDocIssues(issues)).toContain("[docs/middle-dot] README.md:2:");
});

test("reports missing link targets and paths escaping the repository root", () => {
  const issues = check({
    "README.md": "[missing](docs/missing.md)\n[escape](../outside.md)\n[parent](..)\n",
    "AGENTS.md": "# Agents\n",
  });

  expect(issues).toEqual([
    {
      rule: "docs/broken-link",
      file: "README.md",
      line: 1,
      message: 'Link target "docs/missing.md" does not exist.',
    },
    {
      rule: "docs/broken-link",
      file: "README.md",
      line: 2,
      message: 'Link target "../outside.md" escapes the repository root.',
    },
    {
      rule: "docs/broken-link",
      file: "README.md",
      line: 3,
      message: 'Link target ".." escapes the repository root.',
    },
  ]);
});

test("reports missing heading anchors in other files and in the same file", () => {
  const issues = check({
    "README.md": "[bad](docs/a.md#nope)\n[self](#missing)\n",
    "AGENTS.md": "# Agents\n",
    "docs/a.md": "# Present\n",
  });

  expect(issues).toEqual([
    {
      rule: "docs/broken-anchor",
      file: "README.md",
      line: 1,
      message: 'Heading anchor "#nope" does not exist in docs/a.md.',
    },
    {
      rule: "docs/broken-anchor",
      file: "README.md",
      line: 2,
      message: 'Heading anchor "#missing" does not exist in README.md.',
    },
  ]);
});

test("follows links from AGENTS.md through other documents", () => {
  const issues = check({
    "AGENTS.md": "[First](docs/first.md)",
    "docs/first.md": "[Second](second.md)",
    "docs/second.md": "[Third](third.md)",
    "docs/third.md": "# Third",
  });

  expect(issues).toEqual([]);
});

test("reports a self-linked guide with no path from README.md or AGENTS.md", () => {
  const issues = check({
    "README.md": "See [linked](docs/linked.md).\n",
    "AGENTS.md": "# Agents\n",
    "docs/linked.md": "# Linked\n",
    "docs/orphan.md": "# Orphan\n[Back to top](#orphan)",
  });

  expect(issues).toEqual([
    {
      rule: "docs/unlinked-doc",
      file: "docs/orphan.md",
      message: "Document is not reachable from README.md or AGENTS.md.",
    },
  ]);
});

test.each(["undated-note.md", "2026-12-19.md", "2026-12-19-API_errors.md"])(
  "reports an observation named %s instead of YYYY-MM-DD-topic.md",
  (name) => {
    const file = `.agents/observations/${name}`;

    expect(check({ [file]: "# Note" })).toEqual([
      {
        rule: "docs/observation-name",
        file,
        message:
          "Use YYYY-MM-DD-<topic>.md with lowercase words or digits separated by hyphens, e.g. 2026-12-19-api-errors.md.",
      },
    ]);
  },
);

test("accepts an AGENTS.md at the word limit and reports one above it", () => {
  expect(check({ "AGENTS.md": "word ".repeat(300) })).toEqual([]);

  const issues = check({ "AGENTS.md": "word ".repeat(301) });
  expect(issues).toMatchObject([{ rule: "docs/agents-length", file: "AGENTS.md" }]);
  expect(formatDocIssues(issues)).toContain("301 words, above the limit of 300.");
});

test("formats issues with rule ids, locations and the verification command", () => {
  const formatted = formatDocIssues([
    {
      rule: "docs/broken-link",
      file: "README.md",
      line: 3,
      message: 'Link target "gone.md" does not exist.',
    },
    {
      rule: "docs/unlinked-doc",
      file: "docs/orphan.md",
      message: "Document is not reachable from README.md or AGENTS.md.",
    },
  ]);

  expect(formatted).toContain(
    '[docs/broken-link] README.md:3: Link target "gone.md" does not exist.',
  );
  expect(formatted).toContain(
    "[docs/unlinked-doc] docs/orphan.md: Document is not reachable from README.md or AGENTS.md.",
  );
  expect(formatted).toContain("Run `vp test run tools/docs/docs.test.ts` to verify fixes.");
});

test("follows a reference link and reports the stale heading at its definition", () => {
  const issues = check({
    "README.md": "Read the [guide][start].\n\n[start]: docs/guide.md#old-name",
    "docs/guide.md": "# New name",
  });

  expect(issues).toEqual([
    {
      rule: "docs/broken-anchor",
      file: "README.md",
      line: 3,
      message: 'Heading anchor "#old-name" does not exist in docs/guide.md.',
    },
  ]);
});

test("only the first definition of a reference counts", () => {
  const issues = check({
    "README.md": "[Guide][guide]\n\n[guide]: docs/guide.md\n[guide]: missing.md",
    "docs/guide.md": "# Guide",
  });

  expect(issues).toEqual([]);
});

test("follows filenames with spaces, encoded characters and a repository-root link", () => {
  const issues = check({
    "README.md": "[Guide](<docs/my guide.md>) and [setup](docs/my%20guide.md#caf%C3%A9)",
    "docs/my guide.md": "# Café\n\n[Back](/README.md) or [repository root](/)",
  });

  expect(issues).toEqual([]);
});

test("ignores unused definitions and code examples, including a nested fence", () => {
  const issues = check({
    "README.md": [
      "[unused]: missing.md",
      "",
      "````markdown",
      "```",
      "[sample](missing.md)",
      "```",
      "````",
    ].join("\n"),
  });

  expect(issues).toEqual([]);
});

test("a directory link needs a file that would survive a fresh checkout", () => {
  using repo = mkdtempDisposableSync(join(tmpdir(), "friction-docs-"));
  const cwd = repo.path;
  execFileSync("git", ["init", "--quiet"], { cwd });
  const dir = join(cwd, ".agents/observations");
  mkdirSync(dir, { recursive: true });
  const note = join(dir, "2026-12-19-example.md");
  writeFileSync(join(cwd, "README.md"), "[Notes](.agents/observations/)");
  writeFileSync(note, "# Example");

  expect(checkRepositoryDocs(cwd)).toEqual([]);
  execFileSync("git", ["add", "."], { cwd });
  unlinkSync(note);
  writeFileSync(join(cwd, ".gitignore"), "*.tmp");
  writeFileSync(join(dir, "ignored.tmp"), "");

  expect(checkRepositoryDocs(cwd)).toMatchObject([
    { rule: "docs/broken-link", file: "README.md", line: 1 },
  ]);

  writeFileSync(join(dir, ".gitkeep"), "");
  expect(checkRepositoryDocs(cwd)).toEqual([]);
});

test("checks image targets without counting them as navigation", () => {
  const issues = check({
    "README.md": [
      "![Missing](missing.png)",
      "![Preview](docs/orphan.md) and ![Preview][preview]",
      "![Guide][guide] and [Read the guide][guide]",
      "",
      "[preview]: docs/orphan.md",
      "[guide]: docs/guide.md#",
    ].join("\n"),
    "docs/orphan.md": "# Orphan",
    "docs/guide.md": "[Back to top](#)",
  });

  expect(issues).toMatchObject([
    { rule: "docs/broken-link", file: "README.md", line: 1 },
    { rule: "docs/unlinked-doc", file: "docs/orphan.md" },
  ]);
});

test("does not read through a directory replaced by a symlink after staging", () => {
  using repo = mkdtempDisposableSync(join(tmpdir(), "friction-docs-"));
  const cwd = join(repo.path, "checkout");
  const docs = join(cwd, "docs");
  mkdirSync(docs, { recursive: true });
  execFileSync("git", ["init", "--quiet"], { cwd });
  writeFileSync(join(cwd, "README.md"), "[Guide](docs/guide.md)");
  writeFileSync(join(docs, "guide.md"), "# Guide");
  execFileSync("git", ["add", "."], { cwd });

  const moved = join(repo.path, "moved");
  renameSync(docs, moved);
  symlinkSync(moved, docs);

  expect(checkRepositoryDocs(cwd)).toMatchObject([
    { rule: "docs/broken-link", file: "README.md", line: 1 },
  ]);
});

test("the repository documentation passes all deterministic checks", () => {
  expect(formatDocIssues(checkRepositoryDocs())).toBe("");
});
