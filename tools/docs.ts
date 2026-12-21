import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { unescape as decode } from "node:querystring";
import GithubSlugger from "github-slugger";
import { fromMarkdown } from "mdast-util-from-markdown";
import { toString } from "mdast-util-to-string";
import { visit } from "unist-util-visit";

export type DocRule =
  | "docs/broken-link"
  | "docs/broken-anchor"
  | "docs/unlinked-doc"
  | "docs/observation-name";

export type DocIssue = {
  readonly rule: DocRule;
  readonly file: string;
  readonly line?: number;
  readonly message: string;
};

export type DocsSnapshot = {
  readonly markdown: ReadonlyMap<string, string>;
  readonly exists: (relativePath: string) => boolean;
};

type LinkRef = {
  readonly line: number;
  readonly target: string;
};

type ResolvedTarget = {
  readonly path: string;
  readonly anchor: string | undefined;
};

const observationPattern = /^docs\/observations\/\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/;
const entryPoints = ["README.md", "AGENTS.md"] as const;

function parseDocument(content: string) {
  const tree = fromMarkdown(content);
  const slugger = new GithubSlugger();
  const anchors = new Set<string>();
  const links: LinkRef[] = [];
  const references = new Set<string>();

  visit(tree, (node) => {
    if (node.type === "heading") anchors.add(slugger.slug(toString(node, { includeHtml: false })));
    if (node.type === "linkReference" || node.type === "imageReference") {
      references.add(node.identifier);
    }
  });

  // Only the first definition of a used reference supplies a destination.
  visit(tree, (node) => {
    if (node.type === "definition" && !references.delete(node.identifier)) return;
    if (node.type !== "definition" && node.type !== "link" && node.type !== "image") return;
    if (/^(?:[a-z][\w+.-]*:|\/\/)/i.test(node.url)) return;
    links.push({ line: node.position!.start.line, target: node.url });
  });

  return { anchors, links };
}

function resolveTarget(sourceFile: string, target: string): ResolvedTarget | undefined {
  const hash = target.indexOf("#");
  const path = hash === -1 ? target : target.slice(0, hash);
  const anchor = hash === -1 ? undefined : decode(target.slice(hash + 1));
  const destination = decode(path.split("?", 1)[0]!);
  if (!destination) return { path: sourceFile, anchor };

  const relative = destination.startsWith("/")
    ? posix.normalize(destination.slice(1) || ".")
    : posix.join(posix.dirname(sourceFile), destination);
  if (relative === ".." || relative.startsWith("../")) return undefined;

  return { path: relative.replace(/\/$/, ""), anchor };
}

function checkFileLinks(
  file: string,
  links: LinkRef[],
  snapshot: DocsSnapshot,
  documents: ReadonlyMap<string, ReturnType<typeof parseDocument>>,
  edges: Map<string, Set<string>>,
): DocIssue[] {
  const issues: DocIssue[] = [];
  const targets = new Set<string>();
  edges.set(file, targets);

  for (const ref of links) {
    const resolved = resolveTarget(file, ref.target);
    if (!resolved) {
      issues.push({
        rule: "docs/broken-link",
        file,
        line: ref.line,
        message: `Link target "${ref.target}" escapes the repository root.`,
      });
      continue;
    }

    if (!snapshot.exists(resolved.path)) {
      issues.push({
        rule: "docs/broken-link",
        file,
        line: ref.line,
        message: `Link target "${ref.target}" does not exist.`,
      });
      continue;
    }

    if (snapshot.markdown.has(resolved.path)) targets.add(resolved.path);

    const anchors = documents.get(resolved.path)?.anchors;
    if (resolved.anchor !== undefined && anchors && !anchors.has(resolved.anchor)) {
      issues.push({
        rule: "docs/broken-anchor",
        file,
        line: ref.line,
        message: `Heading anchor "#${resolved.anchor}" does not exist in ${resolved.path}.`,
      });
    }
  }

  return issues;
}

function reachableDocs(
  markdown: ReadonlyMap<string, string>,
  edges: ReadonlyMap<string, Set<string>>,
): Set<string> {
  const visited = new Set<string>();
  const queue: string[] = entryPoints.filter((entry) => markdown.has(entry));

  for (let index = 0; index < queue.length; index++) {
    const current = queue[index]!;
    if (visited.has(current)) continue;
    visited.add(current);

    for (const next of edges.get(current) ?? []) {
      if (!visited.has(next)) queue.push(next);
    }
  }

  return visited;
}

function checkDocumentGraphAndNames(
  markdown: ReadonlyMap<string, string>,
  reachable: ReadonlySet<string>,
): DocIssue[] {
  const issues: DocIssue[] = [];

  for (const file of markdown.keys()) {
    if (file.startsWith("docs/observations/")) {
      if (!observationPattern.test(file)) {
        issues.push({
          rule: "docs/observation-name",
          file,
          message: "Observation filename must match YYYY-MM-DD-<topic>.md.",
        });
      }
      continue;
    }

    if (file.startsWith("docs/") && !reachable.has(file)) {
      issues.push({
        rule: "docs/unlinked-doc",
        file,
        message: "Document is not reachable from README.md or AGENTS.md.",
      });
    }
  }

  return issues;
}

export function checkDocs(snapshot: DocsSnapshot): DocIssue[] {
  const documents = new Map<string, ReturnType<typeof parseDocument>>();
  for (const [file, content] of snapshot.markdown) {
    documents.set(file, parseDocument(content));
  }

  const edges = new Map<string, Set<string>>();
  const issues: DocIssue[] = [];
  for (const [file, doc] of documents) {
    issues.push(...checkFileLinks(file, doc.links, snapshot, documents, edges));
  }

  const reachable = reachableDocs(snapshot.markdown, edges);
  issues.push(...checkDocumentGraphAndNames(snapshot.markdown, reachable));
  return issues;
}

export function checkRepositoryDocs(root = process.cwd()): DocIssue[] {
  const output = execFileSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    { cwd: root, encoding: "utf8" },
  );

  const paths = new Set<string>(["."]);
  const markdown = new Map<string, string>();
  for (const file of output.split("\0")) {
    const path = join(root, file);
    if (!lstatSync(path, { throwIfNoEntry: false })?.isFile()) continue;

    paths.add(file);
    for (let dir = posix.dirname(file); !paths.has(dir); dir = posix.dirname(dir)) {
      paths.add(dir);
    }
    if (file.endsWith(".md")) markdown.set(file, readFileSync(path, "utf8"));
  }

  return checkDocs({ markdown, exists: (file) => paths.has(file) });
}

export function formatDocIssues(issues: readonly DocIssue[]): string {
  if (issues.length === 0) return "";
  const lines = issues.map((issue) => {
    const location = issue.line === undefined ? issue.file : `${issue.file}:${issue.line}`;
    return `[${issue.rule}] ${location}: ${issue.message}`;
  });
  return [...lines, "Run `vp test run tools/docs.test.ts` to verify fixes."].join("\n");
}
