import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";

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

const fencePattern = /^\s*(`{3,}|~{3,})/;
const headingPattern = /^#{1,6}\s+(.+?)\s*#*$/;
const linkPattern = /\[[^\]]*\]\(([^)]+)\)/g;
const inlineCodePattern = /`[^`]*`/g;
const inlineLinkPattern = /\[([^\]]+)\]\([^)]+\)/g;
const externalPattern = /^(?:https?|mailto):/i;
const observationPattern = /^docs\/observations\/\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/;
const entryPoints = ["README.md", "AGENTS.md"] as const;

function slugifyHeading(text: string): string {
  return text
    .replace(inlineLinkPattern, "$1")
    .replace(/[`*]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .trim()
    .replace(/\s+/g, "-");
}

function scanOutsideFences(content: string, visit: (line: string, lineNumber: number) => void) {
  let inFence = false;
  const lines = content.split(/\r?\n/);

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index] ?? "";
    if (fencePattern.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (!inFence) visit(line, index + 1);
  }
}

function extractAnchors(content: string): Set<string> {
  const anchors = new Set<string>();
  const counts = new Map<string, number>();

  scanOutsideFences(content, (line) => {
    const match = headingPattern.exec(line);
    if (!match?.[1]) return;

    const base = slugifyHeading(match[1]);
    const seen = counts.get(base) ?? 0;
    counts.set(base, seen + 1);
    anchors.add(seen === 0 ? base : `${base}-${seen}`);
  });

  return anchors;
}

function cleanLinkTarget(raw: string): string | undefined {
  const token = raw.trim().split(/\s+/)[0];
  if (!token) return undefined;

  const unwrapped = token.startsWith("<") && token.endsWith(">") ? token.slice(1, -1) : token;
  if (!unwrapped || externalPattern.test(unwrapped)) return undefined;
  return unwrapped;
}

function extractLinks(content: string): LinkRef[] {
  const refs: LinkRef[] = [];

  scanOutsideFences(content, (line, lineNumber) => {
    const withoutCode = line.replace(inlineCodePattern, "");
    for (const match of withoutCode.matchAll(linkPattern)) {
      const target = match[1] ? cleanLinkTarget(match[1]) : undefined;
      if (target) refs.push({ line: lineNumber, target });
    }
  });

  return refs;
}

function resolveTarget(sourceFile: string, target: string): ResolvedTarget | undefined {
  const hashIndex = target.indexOf("#");
  const rawPath = hashIndex === -1 ? target : target.slice(0, hashIndex);
  const anchor = hashIndex === -1 ? undefined : target.slice(hashIndex + 1);

  if (rawPath === "") return { path: sourceFile, anchor };

  const normalized = posix.normalize(posix.join(posix.dirname(sourceFile), rawPath));
  const stripped = normalized.endsWith("/") ? normalized.slice(0, -1) || "." : normalized;
  if (stripped.startsWith("..") || stripped.startsWith("/")) return undefined;

  return { path: stripped, anchor };
}

function checkFileLinks(
  file: string,
  content: string,
  snapshot: DocsSnapshot,
  anchorsByFile: ReadonlyMap<string, Set<string>>,
  edges: Map<string, Set<string>>,
): DocIssue[] {
  const issues: DocIssue[] = [];
  const targets = new Set<string>();
  edges.set(file, targets);

  for (const ref of extractLinks(content)) {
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

    const anchors = resolved.path.endsWith(".md") ? anchorsByFile.get(resolved.path) : undefined;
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
  const anchorsByFile = new Map<string, Set<string>>();
  for (const [file, content] of snapshot.markdown) {
    anchorsByFile.set(file, extractAnchors(content));
  }

  const edges = new Map<string, Set<string>>();
  const issues: DocIssue[] = [];
  for (const [file, content] of snapshot.markdown) {
    issues.push(...checkFileLinks(file, content, snapshot, anchorsByFile, edges));
  }

  const reachable = reachableDocs(snapshot.markdown, edges);
  issues.push(...checkDocumentGraphAndNames(snapshot.markdown, reachable));
  return issues;
}

export function checkRepositoryDocs(root = process.cwd()): DocIssue[] {
  const output = execFileSync(
    "git",
    ["ls-files", "--cached", "--others", "--exclude-standard", "*.md"],
    { cwd: root, encoding: "utf8" },
  );

  const markdown = new Map<string, string>();
  for (const rawFile of output.split(/\r?\n/)) {
    const file = rawFile.replace(/\\/g, "/");
    if (!file || !existsSync(join(root, file))) continue;
    markdown.set(file, readFileSync(join(root, file), "utf8"));
  }

  return checkDocs({ markdown, exists: (relativePath) => existsSync(join(root, relativePath)) });
}

export function formatDocIssues(issues: readonly DocIssue[]): string {
  if (issues.length === 0) return "";
  const lines = issues.map((issue) => {
    const location = issue.line === undefined ? issue.file : `${issue.file}:${issue.line}`;
    return `[${issue.rule}] ${location}: ${issue.message}`;
  });
  return [...lines, "Run `vp test run tools/docs.test.ts` to verify fixes."].join("\n");
}
