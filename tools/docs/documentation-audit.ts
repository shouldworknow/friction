import { execFileSync } from "node:child_process";
import { z } from "zod";

export function audit(command: string | undefined, root: string, request = github) {
  if (command !== "prepare" && command !== "validate") {
    throw new Error("Usage: vp run documentation-audit prepare|validate");
  }
  if (git(root, "status", "--porcelain", "--untracked-files=all")) {
    throw new Error("Use a clean checkout with all changes committed.");
  }

  return command === "prepare"
    ? prepareDocumentationAudit(root, request)
    : validateRoutineChanges(root, request);
}

function prepareDocumentationAudit(root: string, request: typeof github) {
  const openAuditPullRequests = openPullRequests(request);
  const { main, head } = revisions(root, request);
  if (head !== main) throw new Error(`Start the audit at current main (${main}).`);

  return { revision: head, openAuditPullRequests, openAuditIssues: openIssues(request) };
}

function validateRoutineChanges(root: string, request: typeof github) {
  const openAuditPullRequests = openPullRequests(request);
  if (openAuditPullRequests.length) {
    throw new Error(`Audit PR already open: ${openAuditPullRequests.join(", ")}`);
  }

  const { main, head } = revisions(root, request);
  const branch = git(root, "branch", "--show-current").trim();
  if (!/^docs\/audit-\d{4}-\d{2}-\d{2}$/.test(branch)) {
    throw new Error("Use a docs/audit-YYYY-MM-DD branch for routine fixes.");
  }

  const files = changedFiles(root, main, head);
  if (!files.length) throw new Error("No changes to publish.");
  const rejected = files
    .filter(({ path, regularOnly }) => !regularOnly || !routinePath(path))
    .map(({ path }) => path);
  if (rejected.length) throw new NonRoutineChanges(rejected);
  return { revision: head, openAuditPullRequests };
}

function routinePath(path: string) {
  if (/^\.agents\/observations\/[^/]+\.md$/.test(path)) return true;
  const parts = path.split("/");
  if (parts.some((part) => part.startsWith("."))) return false;
  const name = parts.at(-1);
  if (name === "AGENTS.md" || path === "docs/glossary.md") return false;
  return name === "README.md" || (path.startsWith("docs/") && path.endsWith(".md"));
}

class NonRoutineChanges extends Error {
  readonly paths: string[];

  constructor(paths: string[]) {
    super(`Outside routine documentation: ${paths.join(", ")}`);
    this.paths = paths;
  }
}

function revisions(root: string, request: typeof github) {
  const { sha: main } = commit.parse(JSON.parse(request(`${api}/commits/main`)));
  const head = git(root, "rev-parse", "HEAD").trim();

  return { main, head };
}

function git(root: string, ...args: string[]) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8" });
}

function isRegularOrAbsent(mode: string | undefined) {
  return mode === "100644" || mode === "000000";
}

function changedFiles(root: string, main: string, head: string) {
  // Disabling rename detection gives us both paths. Each record is metadata followed by a path.
  const diff = git(root, "diff", "--no-renames", "--raw", "-z", `${main}...${head}`);
  const fields = diff.split("\0");
  const files = [];
  for (let i = 0; i < fields.length - 1; i += 2) {
    const metadata = fields[i];
    const path = fields[i + 1];
    if (metadata === undefined || path === undefined) throw new Error("Unexpected git diff output");
    const [before, after] = metadata.slice(1).split(" ", 2);
    const regularOnly = isRegularOrAbsent(before) && isRegularOrAbsent(after);
    files.push({ path, regularOnly });
  }
  return files;
}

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

function openIssues(request: typeof github) {
  const { login } = account.parse(JSON.parse(request("user")));
  return pages(request, "issues?state=open&labels=documentation", issueSchema)
    .filter(
      (issue) =>
        !issue.pull_request &&
        issue.user?.login === login &&
        issue.title.startsWith("Documentation audit:"),
    )
    .map(({ number, title }) => ({ number, title }));
}

if (import.meta.main) {
  try {
    console.log(JSON.stringify(audit(process.argv[2], process.cwd()), null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
