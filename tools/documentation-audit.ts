import { execFileSync } from "node:child_process";
import { z } from "zod";

const repository = "shouldworknow/friction";
const api = `repos/${repository}`;

function github(endpoint: string, paginate = false) {
  return execFileSync("gh", ["api", endpoint, ...(paginate ? ["--paginate", "--slurp"] : [])], {
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
}

const commit = z.object({ sha: z.string().regex(/^[0-9a-f]{40}$/) });
const account = z.object({ login: z.string() });
const issueSchema = z.object({
  number: z.number(),
  title: z.string(),
  user: account.nullable(),
  pull_request: z.object({}).optional(),
});
const pullRequest = z.object({
  number: z.number(),
  head: z.object({ ref: z.string(), repo: z.object({ full_name: z.string() }).nullable() }),
});

function pages<T>(request: typeof github, endpoint: string, item: z.ZodType<T>) {
  const response = request(`${api}/${endpoint}&per_page=100`, true);
  return item.array().array().parse(JSON.parse(response)).flat();
}

function openPullRequests(request: typeof github) {
  return pages(request, "pulls?state=open&base=main", pullRequest)
    .filter(({ head }) => head.repo?.full_name === repository && head.ref.startsWith("docs/audit-"))
    .map(({ number }) => number);
}

function routinePath(path: string) {
  const parts = path.split("/");
  if (
    parts.some((part) => part.startsWith(".")) ||
    parts.at(-1) === "AGENTS.md" ||
    path === "docs/glossary.md"
  )
    return false;
  return parts.at(-1) === "README.md" || (path.startsWith("docs/") && path.endsWith(".md"));
}

function git(root: string, ...args: string[]) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8" });
}

function validate(root: string, main: string, head: string) {
  const branch = git(root, "branch", "--show-current").trim();
  if (!/^docs\/audit-\d{4}-\d{2}-\d{2}$/.test(branch)) {
    throw new Error("Use a docs/audit-YYYY-MM-DD branch for routine fixes.");
  }
  // Check both paths of a rename, including a protected file moved into docs/.
  const diff = git(root, "diff", "--no-renames", "--raw", "-z", `${main}...${head}`);
  if (!diff) throw new Error("No changes to publish.");
  // Each raw record pairs metadata with a path. Allow only absent or regular, non-executable files.
  const fields = diff.split("\0");
  const rejected: string[] = [];
  for (let i = 0; i < fields.length - 1; i += 2) {
    const path = fields[i + 1]!;
    if (!/^:(000000|100644) (000000|100644) /.test(fields[i]!) || !routinePath(path)) {
      rejected.push(path);
    }
  }
  if (rejected.length) throw new Error(`Outside routine documentation: ${rejected.join(", ")}`);
}

export function audit(command: string | undefined, root: string, request = github) {
  if (command !== "prepare" && command !== "validate")
    throw new Error("Usage: vp run documentation-audit prepare|validate");
  if (git(root, "status", "--porcelain", "--untracked-files=all"))
    throw new Error("Use a clean checkout with all changes committed.");
  const openAuditPullRequests = openPullRequests(request);
  if (command === "validate" && openAuditPullRequests.length)
    throw new Error(`Audit PR already open: ${openAuditPullRequests.join(", ")}`);
  const { sha: main } = commit.parse(JSON.parse(request(`${api}/commits/main`)));
  const head = git(root, "rev-parse", "HEAD").trim();
  if (command === "validate") {
    validate(root, main, head);
    return { revision: head, openAuditPullRequests };
  }
  if (head !== main) throw new Error(`Start the audit at current main (${main}).`);

  const { login } = account.parse(JSON.parse(request("user")));
  const openAuditIssues = pages(request, "issues?state=open&labels=documentation", issueSchema)
    .filter(
      (issue) =>
        !issue.pull_request &&
        issue.user?.login === login &&
        issue.title.startsWith("Documentation audit:"),
    )
    .map(({ number, title }) => ({ number, title }));
  return { revision: head, openAuditPullRequests, openAuditIssues };
}

if (import.meta.main) {
  try {
    console.log(JSON.stringify(audit(process.argv[2], process.cwd()), null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
