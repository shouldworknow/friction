import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempDisposableSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { expect, test } from "vite-plus/test";
import { audit } from "./documentation-audit.ts";

function checkout(pulls: unknown = [[]]) {
  const repo = mkdtempDisposableSync(join(tmpdir(), "friction-audit-"));
  function git(...args: string[]) {
    return execFileSync("git", args, { cwd: repo.path, encoding: "utf8" }).trim();
  }
  function edit(file: string, text = "updated") {
    const path = join(repo.path, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  }
  function commit() {
    git("add", ".");
    git(
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.com",
      "-c",
      "commit.gpgSign=false",
      "commit",
      "-qm",
      "test",
    );
  }
  git("init", "-q", "-b", "main");
  edit("docs/glossary.md", "Terms");
  commit();
  const main = git("rev-parse", "HEAD");
  git("switch", "-qc", "docs/audit-2026-12-21");
  function github(endpoint: string, paginate = false) {
    if (endpoint.endsWith("/commits/main")) return JSON.stringify({ sha: main });
    if (endpoint === "user") return JSON.stringify({ login: "auditor" });
    if (endpoint.endsWith("/pulls?state=open&base=main&per_page=100") && paginate)
      return JSON.stringify(pulls);
    if (endpoint.endsWith("/issues?state=open&labels=documentation&per_page=100") && paginate)
      return JSON.stringify([
        [
          { number: 42, title: "Documentation audit: terminology", user: { login: "auditor" } },
          { number: 43, title: "Documentation audit: unrelated", user: { login: "other" } },
          { number: 44, title: "Other work", user: { login: "auditor" } },
          {
            number: 45,
            title: "Documentation audit: PR",
            user: { login: "auditor" },
            pull_request: {},
          },
        ],
      ]);
    throw new Error(endpoint);
  }
  return { ...repo, git, edit, commit, main, github, [Symbol.dispose]: () => repo.remove() };
}

test("prepares a full audit even with an outstanding proposal from the audit account", () => {
  using repo = checkout();
  expect(audit("prepare", repo.path, repo.github)).toEqual({
    revision: repo.main,
    openAuditPullRequests: [],
    openAuditIssues: [{ number: 42, title: "Documentation audit: terminology" }],
  });
});

test("finds open audit branches across pages and blocks a second draft without stopping preparation", () => {
  const origin = { full_name: "shouldworknow/friction" };
  using repo = checkout([
    [
      { number: 1, head: { ref: "docs/other", repo: origin } },
      { number: 2, head: { ref: "docs/audit-fork", repo: null } },
    ],
    [{ number: 3, head: { ref: "docs/audit-2026-12-21", repo: origin } }],
  ]);
  expect(audit("prepare", repo.path, repo.github).openAuditPullRequests).toEqual([3]);
  expect(() => audit("validate", repo.path, repo.github)).toThrow("already open");
});

test("stops when GitHub returns an incomplete pull request", () => {
  using repo = checkout([[{ number: 5, head: { ref: "docs/audit-missing-origin" } }]]);
  expect(() => audit("prepare", repo.path, repo.github)).toThrow("repo");
});

test("validates the committed routine edits, including nested READMEs and observations", () => {
  using repo = checkout();
  repo.edit("README.md");
  repo.edit("examples/harbor/README.md");
  repo.edit("docs/development.md");
  repo.edit("docs/observations/2026-12-21-example.md");
  repo.commit();
  expect(() => audit("prepare", repo.path, repo.github)).toThrow("current main");
  expect(audit("validate", repo.path, repo.github).revision).toBe(repo.git("rev-parse", "HEAD"));
});

test("rejects a branch that future audit runs would not discover", () => {
  using repo = checkout();
  repo.git("switch", "-qc", "docs/update");
  repo.edit("README.md");
  repo.commit();
  expect(() => audit("validate", repo.path, repo.github)).toThrow("docs/audit-YYYY-MM-DD");
});

test("rejects protected paths across commits, including a rename into an allowed location", () => {
  using repo = checkout();
  repo.git("mv", "docs/glossary.md", "docs/terms.md");
  for (const path of [
    "AGENTS.md",
    "docs/AGENTS.md",
    ".agents/README.md",
    ".agents/skills/a/SKILL.md",
    "tools/docs.ts",
    "docs/script.ts",
  ]) {
    repo.edit(path);
  }
  repo.commit();
  repo.edit("README.md");
  repo.commit();
  expect(() => audit("validate", repo.path, repo.github)).toThrow(
    /\.agents\/README.md.*\.agents\/skills\/a\/SKILL.md.*AGENTS.md.*docs\/AGENTS.md.*docs\/glossary.md.*docs\/script.ts.*tools\/docs.ts/,
  );
});

test("rejects a symbolic link even when it has a Markdown filename", () => {
  using repo = checkout();
  symlinkSync("docs/glossary.md", join(repo.path, "README.md"));
  repo.commit();
  expect(() => audit("validate", repo.path, repo.github)).toThrow("README.md");
});

test("rejects an empty draft and unfinished work in both commands", () => {
  using repo = checkout();
  expect(() => audit("validate", repo.path, repo.github)).toThrow("No changes");
  repo.edit("README.md");
  expect(() => audit("prepare", repo.path, repo.github)).toThrow("clean");
  repo.git("add", "README.md");
  expect(() => audit("validate", repo.path, repo.github)).toThrow("clean");
  repo.commit();
  repo.edit("docs/glossary.md", "draft");
  expect(() => audit("validate", repo.path, repo.github)).toThrow("clean");
});
