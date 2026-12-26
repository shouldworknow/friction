import { changedFiles } from "./changed-files.ts";

/**
 * Finds the files in a change that only a person may approve, so that no
 * improvement merges by itself with a change to them.
 */

const protectedFiles = {
  "the toolchain, dependencies and shared configuration": [
    /^[^/]+$/,
    /(^|\/)(package|tsconfig)\.json$/,
    /\.config\.ts$/,
  ],
  "checks, evaluations and repository settings": [/^tools\//, /^evals\//, /^infrastructure\//],
  "guidance for agents and engineering decisions": [
    /(^|\/)(AGENTS|CLAUDE)(\.local)?\.md$/,
    /^docs\/(decisions|engineering)\//,
    /^interfaces\/skills\//,
  ],
  // Such as .github, .agents and .storybook.
  "hidden configuration": [/(^|\/)\.[^/]/],
  "the database and its migrations": [
    /^app\/database\//,
    /^foundations\/database\//,
    /\/persistence\/schema\.ts$/,
  ],
  "access and credentials": [
    /\/access\//,
    /^app\/(assembly|runtime\/local)\//,
    /credential|isolation|authoriz/i,
    // These check who is asking.
    /^capabilities\/(sources|workspaces)\/operations\//,
    /^interfaces\/(cli\/(.+\/)?server|mcp\/index)\.ts$/,
  ],
  "masking and privacy": [
    /redact|mask|disclosure|privacy|kingfisher/i,
    // These decide what is masked before Friction saves it.
    /^capabilities\/ingestion\/operations\/(session\/|imports\.ts|reviews\.ts)/,
  ],
  "what the MCP tools promise": [/^capabilities\/[^/]+\/ai\//],
  "expected screenshots": [/\/screenshots\//],
  "what the analyst may read and run": [
    /^capabilities\/analysis\/integrations\//,
    /^capabilities\/analysis\/core\/claude-code\.ts$/,
  ],
};

export const protections = Object.entries(protectedFiles).flatMap(([subject, patterns]) =>
  patterns.map((pattern) => ({ subject, pattern })),
);

export function needsPerson(file: string): boolean {
  return protections.some(({ pattern }) => pattern.test(file));
}

if (import.meta.main) {
  const [range] = process.argv.slice(2);
  if (range === undefined) throw new Error("Name the range of commits to check.");
  console.log(JSON.stringify(changedFiles(range).filter(needsPerson)));
}
