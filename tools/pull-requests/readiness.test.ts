import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempDisposableSync, renameSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vite-plus/test";
import { changesSince, readiness, report } from "./readiness.ts";

const unreviewed = { body: "", reviews: [] };
const review = "## Independent review\n\nThe design is sound.";

test.each([
  ["docs/decisions/0019-queues.md", "architecture"],
  ["boundaries.config.ts", "architecture"],
  ["capabilities/sources/package.json", "packages and dependencies"],
  ["pnpm-workspace.yaml", "packages and dependencies"],
  ["docs/glossary.md", "domain language"],
  ["app/database/migrations/0004_findings.sql", "database schema"],
  ["AGENTS.md", "agent guidance"],
  [".agents/skills/tdd/SKILL.md", "agent guidance"],
  [".github/workflows/verify.yml", "checks"],
  ["tools/checks/lint.test.ts", "checks"],
  ["vite.config.ts", "checks"],
])("a change to %s needs a decision about %s", (path, about) => {
  expect(readiness([{ path, lines: 1 }], unreviewed)).toEqual({
    decide: [about],
    missing: [`"Your decision" (${about})`],
  });
});

test("an ordinary small change needs neither", () => {
  const changes = [
    { path: "capabilities/sources/core/source.ts", lines: 150 },
    { path: ".agents/observations/2026-12-25-slow-tests.md", lines: 49 },
  ];
  expect(readiness(changes, unreviewed)).toEqual({ decide: [], missing: [] });
});

test("200 lines across files need an independent review", () => {
  const changes = [
    { path: "app/main.ts", lines: 150 },
    { path: "app/tests/main.test.ts", lines: 50 },
  ];
  const { missing } = readiness(changes, { body: "", reviews: ["Looks good to me."] });
  expect(missing).toEqual(["an independent review"]);
  expect(readiness(changes, { body: "", reviews: ["Thanks", review] }).missing).toEqual([]);
});

test("generated files don't count toward the size", () => {
  const changes = [
    { path: "pnpm-lock.yaml", lines: 900 },
    { path: "capabilities/access/persistence/database.d.ts", lines: 900 },
  ];
  expect(readiness(changes, unreviewed).missing).toEqual([]);
});

test("the decision needs words under its heading", () => {
  const changes = [{ path: "docs/glossary.md", lines: 1 }];
  const missingWith = (body: string) => readiness(changes, { body, reviews: [] }).missing;
  expect(missingWith("Intro\r\n\r\n## Your decision\r\n\r\nRename Step.")).toEqual([]);
  expect(missingWith("## Your decision\n")).toHaveLength(1);
  expect(missingWith("## Your decision\n\n## Why\n\nIt was unclear.")).toHaveLength(1);
});

test("a moved file counts at both paths, and only its edited lines count", () => {
  using temporary = mkdtempDisposableSync(join(tmpdir(), "friction-readiness-"));
  const cwd = temporary.path;
  const git = (...args: string[]) => execFileSync("git", args, { cwd });
  const commit = () => {
    git("add", "--all");
    git("-c", "user.name=Test", "-c", "user.email=test@example.com", "commit", "--quiet", "-mTest");
  };
  git("init", "--quiet");
  mkdirSync(join(cwd, "docs"));
  writeFileSync(join(cwd, "docs/glossary.md"), "A term\n".repeat(20));
  commit();
  renameSync(join(cwd, "docs/glossary.md"), join(cwd, "terms.md"));
  writeFileSync(join(cwd, "terms.md"), `${"A term\n".repeat(20)}Another\n`);
  writeFileSync(join(cwd, "added.ts"), "one\ntwo\n");
  writeFileSync(join(cwd, "image.png"), Buffer.from([0, 1, 2]));
  commit();

  expect(changesSince("HEAD^1", cwd)).toEqual([
    { path: "added.ts", lines: 2 },
    { path: "image.png", lines: 0 },
    { path: "docs/glossary.md", lines: 0 },
    { path: "terms.md", lines: 1 },
  ]);
});

const glossary = [{ path: "docs/glossary.md", lines: 1 }];
const source = [{ path: "app/main.ts", lines: 200 }];

test.each([
  {
    name: "a missing decision fails and adds the label",
    changes: glossary,
    body: null,
    labels: [{ name: "bug" }],
    sent: [
      "repo/issues/7/labels --method POST -f labels[]=decision",
      'repo/statuses/abc --method POST -f context=review -f state=failure -f description=Add "Your decision" (domain language)',
    ],
  },
  {
    name: "an explained decision passes and keeps the label",
    changes: glossary,
    body: "## Your decision\n\nRename Step.",
    labels: [{ name: "decision" }],
    sent: [
      "repo/statuses/abc --method POST -f context=review -f state=success -f description=Nothing is missing",
    ],
  },
  {
    name: "a reviewed change without a decision passes and loses the label",
    changes: source,
    body: "",
    labels: [{ name: "bug" }, { name: "decision" }],
    sent: [
      "repo/issues/7/labels/decision --method DELETE",
      "repo/statuses/abc --method POST -f context=review -f state=success -f description=Nothing is missing",
    ],
  },
])("$name", ({ changes, body, labels, sent }) => {
  const answers = [{ body }, [{ body: null }, { body: review }], labels].map((answer) =>
    JSON.stringify(answer),
  );
  const requests: string[] = [];
  const request = (...args: string[]) => {
    requests.push(args.join(" "));
    return String(answers.shift());
  };

  report({ api: "repo", number: "7", head: "abc" }, changes, request);

  expect(requests).toEqual([
    "repo/pulls/7",
    "repo/pulls/7/reviews?per_page=100",
    "repo/issues/7/labels",
    ...sent,
  ]);
});
