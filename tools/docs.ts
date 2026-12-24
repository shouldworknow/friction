import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { unescape as decode } from "node:querystring";
import GithubSlugger from "github-slugger";
import { fromMarkdown } from "mdast-util-from-markdown";
import { toString } from "mdast-util-to-string";
import { visit } from "unist-util-visit";

type DocRule =
  | "docs/broken-link"
  | "docs/broken-anchor"
  | "docs/unlinked-doc"
  | "docs/observation-name"
  | "docs/agents-length";

type DocIssue = {
  readonly rule: DocRule;
  readonly file: string;
  readonly line?: number | undefined;
  readonly message: string;
};

type LinkRef = {
  readonly kind: "link" | "image";
  readonly line: number | undefined;
  readonly target: string;
  readonly resolved: ResolvedTarget | undefined;
};

type ResolvedTarget = {
  readonly path: string;
  readonly anchor: string | undefined;
};

const observationPattern =
  /^\.agents\/observations\/\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/;
const entryPoints = ["README.md", "AGENTS.md"] as const;
// Agents load this file for every task. Raising the limit needs a person's agreement.
const agentsWordLimit = 300;

function parseDocument(file: string, content: string) {
  const tree = fromMarkdown(content);
  const slugger = new GithubSlugger();
  const anchors = new Set<string>();
  const links: LinkRef[] = [];
  const references = new Map<string, LinkRef["kind"]>();

  visit(tree, (node) => {
    if (node.type === "heading") anchors.add(slugger.slug(toString(node, { includeHtml: false })));
    if (node.type === "linkReference") references.set(node.identifier, "link");
    if (node.type === "imageReference" && !references.has(node.identifier)) {
      references.set(node.identifier, "image");
    }
  });

  // Only the first definition of a used reference supplies a destination.
  visit(tree, (node) => {
    if (node.type !== "definition" && node.type !== "link" && node.type !== "image") return;
    const kind = node.type === "definition" ? references.get(node.identifier) : node.type;
    if (!kind) return;
    if (node.type === "definition") references.delete(node.identifier);

    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(node.url)) return;
    links.push({
      kind,
      line: node.position?.start.line,
      target: node.url,
      resolved: resolveTarget(file, node.url),
    });
  });

  return { anchors, links, words: content.split(/\s+/).filter(Boolean).length };
}

function resolveTarget(sourceFile: string, target: string): ResolvedTarget | undefined {
  const hash = target.indexOf("#");
  const path = hash === -1 ? target : target.slice(0, hash);
  const anchor = hash === -1 ? undefined : decode(target.slice(hash + 1));
  const destination = decode(path.replace(/\?.*$/s, ""));
  if (!destination) return { path: sourceFile, anchor };

  const relative = destination.startsWith("/")
    ? posix.normalize(destination.slice(1) || ".")
    : posix.join(posix.dirname(sourceFile), destination);
  if (relative === ".." || relative.startsWith("../")) return undefined;

  return { path: relative.replace(/\/$/, ""), anchor };
}

function gitPaths(root: string, ...args: string[]) {
  return execFileSync("git", [...args, "-z"], { cwd: root, encoding: "utf8" })
    .split("\0")
    .filter(Boolean);
}

function readRepository(root: string) {
  const files = gitPaths(root, "ls-files", "--cached", "--others", "--exclude-standard");
  // The index can still list children of a removed or replaced directory.
  const deleted = new Set(gitPaths(root, "diff-files", "--name-only", "--diff-filter=D"));

  const paths = new Set<string>(["."]);
  const documents = new Map<string, ReturnType<typeof parseDocument>>();
  for (const file of files) {
    if (deleted.has(file)) continue;
    const path = join(root, file);
    if (!lstatSync(path, { throwIfNoEntry: false })?.isFile()) continue;

    paths.add(file);
    for (let dir = posix.dirname(file); !paths.has(dir); dir = posix.dirname(dir)) {
      paths.add(dir);
    }
    if (file.endsWith(".md")) documents.set(file, parseDocument(file, readFileSync(path, "utf8")));
  }

  return { paths, documents };
}

type Repository = ReturnType<typeof readRepository>;

function linkIssue(repo: Repository, file: string, link: LinkRef): DocIssue | undefined {
  const { line, target, resolved } = link;
  if (!resolved || !repo.paths.has(resolved.path)) {
    const reason = resolved ? "does not exist" : "escapes the repository root";
    return { rule: "docs/broken-link", file, line, message: `Link target "${target}" ${reason}.` };
  }

  const { path, anchor } = resolved;
  const destination = repo.documents.get(path);
  if (anchor && destination && !destination.anchors.has(anchor)) {
    return {
      rule: "docs/broken-anchor",
      file,
      line,
      message: `Heading anchor "#${anchor}" does not exist in ${path}.`,
    };
  }
  return undefined;
}

function reachableDocs({ documents }: Repository) {
  const reachable = new Set<string>(entryPoints);
  for (const file of reachable) {
    for (const { kind, resolved } of documents.get(file)?.links ?? []) {
      if (kind === "link" && resolved && documents.has(resolved.path)) reachable.add(resolved.path);
    }
  }
  return reachable;
}

function agentsLengthIssues({ documents }: Repository): DocIssue[] {
  const words = documents.get("AGENTS.md")?.words ?? 0;
  if (words <= agentsWordLimit) return [];
  return [
    {
      rule: "docs/agents-length",
      file: "AGENTS.md",
      message: `${words} words, above the limit of ${agentsWordLimit}. Move what only some tasks need to its own home, listed in docs/engineering/development.md#write-documentation. Raising the limit needs a person's agreement.`,
    },
  ];
}

export function checkRepositoryDocs(root = process.cwd()): DocIssue[] {
  const repo = readRepository(root);
  const reachable = reachableDocs(repo);
  const issues: DocIssue[] = agentsLengthIssues(repo);

  for (const [file, document] of repo.documents) {
    for (const link of document.links) {
      const issue = linkIssue(repo, file, link);
      if (issue) issues.push(issue);
    }

    if (file.startsWith(".agents/observations/")) {
      if (!observationPattern.test(file)) {
        issues.push({
          rule: "docs/observation-name",
          file,
          message:
            "Use YYYY-MM-DD-<topic>.md with lowercase words or digits separated by hyphens, e.g. 2026-12-19-api-errors.md.",
        });
      }
    } else if (file.startsWith("docs/") && !reachable.has(file)) {
      issues.push({
        rule: "docs/unlinked-doc",
        file,
        message: "Document is not reachable from README.md or AGENTS.md.",
      });
    }
  }

  return issues;
}

export function formatDocIssues(issues: readonly DocIssue[]): string {
  if (issues.length === 0) return "";
  const lines = issues.map((issue) => {
    const location = issue.line === undefined ? issue.file : `${issue.file}:${issue.line}`;
    return `[${issue.rule}] ${location}: ${issue.message}`;
  });
  return [...lines, "Run `vp test run tools/docs.test.ts` to verify fixes."].join("\n");
}
