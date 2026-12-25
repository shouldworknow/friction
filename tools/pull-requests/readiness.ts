import { execFileSync } from "node:child_process";
import { z } from "zod";

/** Says whether a pull request needs an independent review or a decision from a person, and has it. */

const decisions = [
  {
    about: "architecture",
    paths:
      /^(boundaries\.(config|plugin)\.ts|docs\/decisions\/.+|docs\/engineering\/(architecture|principles)\.md)$/,
  },
  { about: "packages and dependencies", paths: /(^|\/)package\.json$|^pnpm-workspace\.yaml$/ },
  { about: "domain language", paths: /^docs\/glossary\.md$/ },
  { about: "database schema", paths: /^app\/database\/migrations\/.+\.sql$/ },
  {
    about: "agent guidance",
    paths: /(^|\/)AGENTS\.md$|^\.agents\/(skills|playbooks)\/|^\.claude\//,
  },
  {
    about: "checks",
    paths:
      /^(\.github\/|\.vite-hooks\/|tools\/(checks|pull-requests)\/|(vite|commitlint)\.config\.ts$|\.fallowrc\.jsonc$|tsconfig\.json$)/,
  },
];

const measured = /\.(tsx?|md)$/;
const generated = /\.d\.ts$/;
const substantial = 200;
const label = "decision";

// GitHub sends null for an empty description or review.
const written = z.object({
  body: z
    .string()
    .nullable()
    .transform((body) => body ?? ""),
});

type Change = { path: string; lines: number };
type PullRequest = { body: string; reviews: string[] };

export function readiness(changes: Change[], { body, reviews }: PullRequest) {
  const decide = decisions
    .filter(({ paths }) => changes.some(({ path }) => paths.test(path)))
    .map(({ about }) => about);
  const lines = changes
    .filter(({ path }) => measured.test(path) && !generated.test(path))
    .reduce((total, change) => total + change.lines, 0);

  const missing: string[] = [];
  if (lines >= substantial && !reviews.some((review) => /^## Independent review\s/u.test(review))) {
    missing.push("an independent review");
  }
  if (decide.length > 0 && !/^## Your decision\s+[^\s#]/mu.test(body)) {
    missing.push(`"Your decision" (${decide.join(", ")})`);
  }
  return { decide, missing };
}

export function changesSince(base: string, cwd = process.cwd()): Change[] {
  const args = ["diff", "--numstat", "--find-renames", "-z", base, "HEAD"];
  const fields = execFileSync("git", args, { cwd, encoding: "utf8" }).split("\0");
  const changes: Change[] = [];
  for (let i = 0; i < fields.length - 1; i += 1) {
    const [added, removed, path] = z
      .tuple([z.string(), z.string(), z.string()])
      .parse(fields[i]?.split("\t"));
    // Git counts no lines in a binary file, and puts both paths of a rename in the next fields.
    const lines = (Number(added) || 0) + (Number(removed) || 0);
    if (path) changes.push({ path, lines });
    else {
      changes.push({ path: fields[i + 1] ?? "", lines: 0 }, { path: fields[i + 2] ?? "", lines });
      i += 2;
    }
  }
  return changes;
}

/** Labels the pull request and sets its `review` status, which a later review can replace. */
export function report(
  { api, number, head }: { api: string; number: string; head: string },
  changes: Change[],
  request = github,
) {
  const read = (path: string): unknown => JSON.parse(request(path));
  const pull = `${api}/pulls/${number}`;
  const { body } = written.parse(read(pull));
  const reviews = z.array(written).parse(read(`${pull}/reviews?per_page=100`));
  const { decide, missing } = readiness(changes, { body, reviews: reviews.map((r) => r.body) });

  const labels = `${api}/issues/${number}/labels`;
  const labelled = z
    .array(z.object({ name: z.string() }))
    .parse(read(labels))
    .some(({ name }) => name === label);
  if (decide.length > 0 && !labelled) {
    request(labels, "--method", "POST", "-f", `labels[]=${label}`);
  }
  if (decide.length === 0 && labelled) request(`${labels}/${label}`, "--method", "DELETE");

  const state = missing.length > 0 ? "failure" : "success";
  const description = missing.length > 0 ? `Add ${missing.join(" and ")}` : "Nothing is missing";
  const status = ["context=review", `state=${state}`, `description=${description.slice(0, 140)}`];
  request(`${api}/statuses/${head}`, "--method", "POST", ...status.flatMap((f) => ["-f", f]));
  return description;
}

function github(path: string, ...options: string[]) {
  return execFileSync("gh", ["api", path, ...options], { encoding: "utf8" });
}

if (import.meta.main) {
  const [base, number, head] = process.argv.slice(2);
  const repository = process.env["GITHUB_REPOSITORY"];
  if (!base || !number || !head || !repository) {
    throw new Error("Name the commit to compare with, the pull request and its latest commit.");
  }
  console.log(report({ api: `repos/${repository}`, number, head }, changesSince(base)));
}
