import { execFileSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempDisposableSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { expect, test } from "vite-plus/test";
import { audit } from "./documentation-audit.ts";

type OpenWork = { pullPages?: unknown[][]; issues?: unknown[] };

function github(main: string, { pullPages = [[]], issues = [] }: OpenWork) {
  const api = "repos/shouldworknow/friction";
  return (endpoint: string, paginate = false) => {
    if (endpoint === "user") return JSON.stringify({ login: "auditor" });
    if (endpoint === `${api}/commits/main`) return JSON.stringify({ sha: main });
    if (paginate && endpoint === `${api}/pulls?state=open&base=main&per_page=100`)
      return JSON.stringify(pullPages);
    if (paginate && endpoint === `${api}/issues?state=open&labels=documentation&per_page=100`)
      return JSON.stringify([issues]);
    throw new Error(`Unexpected GitHub request: ${endpoint}`);
  };
}

function checkout({ files = {}, ...work }: OpenWork & { files?: Record<string, number> } = {}) {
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
    const author = ["-c", "user.name=Test", "-c", "user.email=test@example.com"];
    git(...author, "commit", "--no-gpg-sign", "-qm", "test");
  }

  git("init", "-q", "-b", "main");
  edit("docs/glossary.md", "Terms");
  for (const [file, mode] of Object.entries(files)) {
    edit(file);
    chmodSync(join(repo.path, file), mode);
  }
  commit();
  const main = git("rev-parse", "HEAD");
  git("switch", "-qc", "docs/audit-2026-12-21");

  const request = github(main, work);
  return {
    path: repo.path,
    git,
    edit,
    commit,
    main,
    prepare: () => audit("prepare", repo.path, request),
    validate: () => audit("validate", repo.path, request),
    [Symbol.dispose]: () => repo.remove(),
  };
}

test("reports only proposals from the audit account and continues preparation", () => {
  const user = { login: "auditor" };
  using repo = checkout({
    issues: [
      { number: 42, title: "Documentation audit: terminology", user },
      { number: 43, title: "Documentation audit: unrelated", user: { login: "other" } },
      { number: 44, title: "Other work", user },
      { number: 45, title: "Documentation audit: PR", user, pull_request: {} },
    ],
  });
  expect(repo.prepare()).toEqual({
    revision: repo.main,
    openAuditPullRequests: [],
    openAuditIssues: [{ number: 42, title: "Documentation audit: terminology" }],
  });
});

test("finds open audit branches across pages and blocks a second draft without stopping preparation", () => {
  const origin = { full_name: "shouldworknow/friction" };
  using repo = checkout({
    pullPages: [
      [
        { number: 1, head: { ref: "docs/other", repo: origin } },
        { number: 2, head: { ref: "docs/audit-fork", repo: null } },
      ],
      [{ number: 3, head: { ref: "docs/audit-2026-12-21", repo: origin } }],
    ],
  });
  expect(repo.prepare().openAuditPullRequests).toEqual([3]);
  expect(repo.validate).toThrow("already open");
});

test("stops when GitHub returns an incomplete pull request", () => {
  using repo = checkout({
    pullPages: [[{ number: 5, head: { ref: "docs/audit-missing-origin" } }]],
  });
  expect(repo.prepare).toThrow("repo");
});

test("validates the committed routine edits, including nested READMEs and observations", () => {
  using repo = checkout({ files: { "docs/old.md": 0o644 } });
  repo.edit("README.md");
  repo.git("rm", "docs/old.md");
  repo.edit("examples/harbor/README.md");
  repo.edit("docs/development.md");
  repo.edit(".agents/observations/2026-12-21-example.md");
  repo.commit();
  expect(repo.prepare).toThrow("current main");
  expect(repo.validate()).toEqual({
    revision: repo.git("rev-parse", "HEAD"),
    openAuditPullRequests: [],
  });
});

test.each(["docs/update", "docs/audit-2026"])("rejects a branch named %s", (branch) => {
  using repo = checkout();
  repo.git("switch", "-qc", branch);
  repo.edit("README.md");
  repo.commit();
  expect(repo.validate).toThrow("docs/audit-YYYY-MM-DD");
});

test("rejects protected paths across commits, including a rename into an allowed location", () => {
  using repo = checkout();
  repo.git("mv", "docs/glossary.md", "docs/terms.md");
  const protectedPaths = [
    ".agents/README.md",
    ".agents/observations/script.ts",
    ".agents/skills/a/SKILL.md",
    "AGENTS.md",
    "docs/AGENTS.md",
    "docs/script.ts",
    "tools/docs/docs.ts",
  ];
  for (const path of protectedPaths) repo.edit(path);
  repo.commit();
  repo.edit("README.md");
  repo.commit();

  const paths = [...protectedPaths, "docs/glossary.md"].toSorted();
  expect(repo.validate).toThrow(expect.objectContaining({ paths }));
});

test("rejects both adding and removing executable permissions on Markdown files", () => {
  using repo = checkout({ files: { "docs/executable.md": 0o755 } });
  repo.edit("docs/new.md");
  chmodSync(join(repo.path, "docs/new.md"), 0o755);
  chmodSync(join(repo.path, "docs/executable.md"), 0o644);
  repo.commit();
  expect(repo.validate).toThrow(
    expect.objectContaining({ paths: ["docs/executable.md", "docs/new.md"] }),
  );
});

test("rejects a symbolic link even when it has a Markdown filename", () => {
  using repo = checkout();
  symlinkSync("docs/glossary.md", join(repo.path, "README.md"));
  repo.commit();
  expect(repo.validate).toThrow("Outside routine documentation: README.md");
});

test("explains the available commands before inspecting the checkout", () => {
  expect(() => audit(undefined, "missing")).toThrow(
    "Usage: vp run documentation-audit prepare|validate",
  );
});

test("rejects an empty draft and unfinished work in both commands", () => {
  using repo = checkout();
  expect(repo.validate).toThrow("No changes");
  repo.edit("README.md");
  expect(repo.prepare).toThrow("clean");
  repo.git("add", "README.md");
  expect(repo.validate).toThrow("clean");
  repo.commit();
  repo.edit("docs/glossary.md", "draft");
  expect(repo.validate).toThrow("clean");
});
