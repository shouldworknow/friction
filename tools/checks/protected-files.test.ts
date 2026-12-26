import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vite-plus/test";
import { needsPerson, protections } from "./protected-files.ts";

const tracked = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0");

describe("a person approves changes to", () => {
  test.each([
    ".agents/skills/code-review/SKILL.md",
    ".github/workflows/improvements.yml",
    "AGENTS.md",
    "app/assembly/server.ts",
    "app/database/migrations/0003_workspace_isolation.sql",
    "app/runtime/local/credentials.ts",
    "app/tests/access/access.test.ts",
    "capabilities/access/operations/authorization.ts",
    "capabilities/analysis/integrations/unreadable.ts",
    "capabilities/ingestion/integrations/kingfisher.ts",
    "capabilities/ingestion/operations/imports.ts",
    "capabilities/ingestion/operations/session/content.ts",
    "capabilities/ingestion/tests/masking/masking-links.test.ts",
    "capabilities/sources/ai/index.ts",
    "capabilities/sources/operations/disclosure.ts",
    "capabilities/sources/package.json",
    "capabilities/sources/persistence/schema.ts",
    "docs/engineering/development.md",
    "evals/analysis/criteria.ts",
    "foundations/database/isolation.ts",
    "foundations/design-system/.storybook/preview.tsx",
    "foundations/design-system/screenshots/src/components/field/SecretField.stories.tsx/Token.dark.png",
    "infrastructure/github/main.tf",
    "interfaces/cli/access/contract.ts",
    "interfaces/cli/server.ts",
    "interfaces/mcp/index.ts",
    "interfaces/skills/friction-investigate/SKILL.md",
    "pnpm-lock.yaml",
    "tools/checks/protected-files.ts",
    "vite.config.ts",
  ])("%s", (file) => {
    expect(needsPerson(file)).toBe(true);
  });

  test("guidance added beside any code", () => {
    expect(needsPerson("interfaces/cli/CLAUDE.md")).toBe(true);
  });
});

test.each([
  "app/tests/sources/records-cli.test.ts",
  "capabilities/sources/core/record-page.ts",
  "docs/glossary.md",
  "foundations/design-system/src/components/button/Button.tsx",
  "interfaces/cli/records/client.ts",
])("a change to %s can merge without a person", (file) => {
  expect(needsPerson(file)).toBe(false);
});

test("every file that checks access is protected", () => {
  const checksAccess = /\b(requireRead|requireDeveloper|requireInstallation|\.authorize)\(/;
  const checking = tracked
    .filter((file) => /^(app|capabilities|interfaces)\/.*\.ts$/.test(file))
    .filter((file) => !/\/testing\b|\.test\.ts$/.test(file))
    .filter((file) => checksAccess.test(readFileSync(file, "utf8")));
  expect(checking).toContain("capabilities/sources/operations/sources.ts");
  expect(checking.filter((file) => !needsPerson(file))).toEqual([]);
});

// Moving protected code would otherwise leave it unprotected.
test.each(protections)("$pattern still protects $subject", ({ pattern }) => {
  expect(tracked.some((file) => pattern.test(file))).toBe(true);
});
