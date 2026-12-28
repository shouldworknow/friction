import { assert, expect, test } from "vite-plus/test";
import { z } from "zod";
import { runInWorkspace } from "./testing.ts";

// The Effect checks look for directives anywhere in a file, including this one.
const effectDirective = ["@effect", "diagnostics"].join("-");

// Stand in for React and the generated style functions, which this workspace doesn't have.
const styling = `/** @jsxRuntime classic */
/** @jsx element */
declare function css(styles: object): string;
declare function cva(recipe: object): string;
declare function element(...args: unknown[]): string;
declare namespace element.JSX {
  type Element = string;
  type IntrinsicElements = { div: object };
}
`;

type Example = { rule: string; file?: string; count?: number; rejected: string; accepted: string };

const examples: Record<string, Example> = {
  "unexplained compiler suppression": {
    rule: "typescript(ban-ts-comment)",
    rejected: `// @ts-expect-error\nexport const count: number = "one";\n`,
    accepted: `// @ts-expect-error Text cannot stand in for a number.\nexport const count: number = "one";\n`,
  },
  "ignored compiler error": {
    rule: "typescript(ban-ts-comment)",
    rejected: `// @ts-ignore Text cannot stand in for a number.\nexport const count: number = "one";\n`,
    accepted: `export const count: number = 1;\n`,
  },
  "asserted presence": {
    rule: "typescript(no-non-null-assertion)",
    rejected: `export const size = (names: string[]) => names[0]!.length;\n`,
    accepted: `export const size = (names: string[]) => names[0]?.length;\n`,
  },
  "asserted presence in a test": {
    rule: "typescript(no-non-null-assertion)",
    file: "tools/presence.test.ts",
    rejected: `import { expect, test } from "vite-plus/test";

test("first name", () => {
  const names = ["Sam"];
  expect(names[0]!.length).toBe(3);
});
`,
    accepted: `import { expect, test } from "vite-plus/test";

test("first name", () => {
  const names = ["Sam"];
  expect(names[0]).toBe("Sam");
});
`,
  },
  "swallowed failure": {
    rule: "eslint(no-empty)",
    rejected: `export function read(load: () => string) {
  try {
    return load();
  } catch {}
  return undefined;
}
`,
    accepted: `export function read(load: () => string) {
  try {
    return load();
  } catch {
    return undefined;
  }
}
`,
  },
  "thrown text": {
    rule: "typescript(only-throw-error)",
    rejected: `export function stop() {\n  throw "Stopped";\n}\n`,
    accepted: `export function stop() {\n  throw new Error("Stopped");\n}\n`,
  },
  "rejected text": {
    rule: "typescript(prefer-promise-reject-errors)",
    rejected: `export const stop = () => Promise.reject("Stopped");\n`,
    accepted: `export const stop = () => Promise.reject(new Error("Stopped"));\n`,
  },
  "promise escaping its catch": {
    rule: "typescript(return-await)",
    rejected: `export async function read(load: () => Promise<string>) {
  try {
    return load();
  } catch {
    return "missing";
  }
}
`,
    accepted: `export async function read(load: () => Promise<string>) {
  try {
    return await load();
  } catch {
    return "missing";
  }
}
`,
  },
  "impossible check": {
    rule: "typescript(no-unnecessary-condition)",
    rejected: `export const size = (names: string[]) => (names ? names.length : 0);\n`,
    accepted: `export async function wait(ready: () => Promise<boolean>, names?: string[]) {
  while (true) {
    if (await ready()) return names ? names.length : 0;
  }
}
`,
  },
  "chained check": {
    rule: "typescript(prefer-optional-chain)",
    rejected: `export const size = (names?: string[]) => names && names.length;\n`,
    accepted: `export const size = (names?: string[]) => names?.length;\n`,
  },
  "default replacing zero": {
    rule: "typescript(prefer-nullish-coalescing)",
    rejected: `export const listen = (port?: number) => port || 3000;\n`,
    accepted: `export const listen = (port?: number) => port ?? 3000;\n`,
  },
  "loose equality": {
    rule: "eslint(eqeqeq)",
    rejected: `export const empty = (name: string) => name == "";\n`,
    accepted: `export const absent = (name?: string | null) => name == null;\nexport const present = (name?: string | null) => name != null;\n`,
  },
  "reassigned parameter": {
    rule: "eslint(no-param-reassign)",
    rejected: `export function tidy(name: string) {\n  name = name.trim();\n  return name;\n}\n`,
    accepted: `export function tidy(name: string) {\n  const tidied = name.trim();\n  return tidied;\n}\n`,
  },
  "mutable export": {
    rule: "import(no-mutable-exports)",
    rejected: `export let count = 0;\nexport function add() {\n  count += 1;\n}\n`,
    accepted: `let count = 0;\nexport function add() {\n  count += 1;\n  return count;\n}\n`,
  },
  "unused assignment": {
    rule: "eslint(no-useless-assignment)",
    rejected: `export function double(n: number) {\n  let result = 0;\n  result = n * 2;\n  return result;\n}\n`,
    accepted: `export function double(n: number) {\n  const result = n * 2;\n  return result;\n}\n`,
  },
  "joined text": {
    rule: "eslint(prefer-template)",
    rejected: `export const address = (port: number) => "localhost:" + port;\n`,
    accepted: `export const address = (port: number) => \`localhost:\${port}\`;\n`,
  },
  "deprecated API": {
    rule: "typescript(no-deprecated)",
    rejected: `/** @deprecated Use port. */\nconst legacyPort = 3000;\nexport const address = \`localhost:\${legacyPort}\`;\n`,
    accepted: `const port = 3000;\nexport const address = \`localhost:\${port}\`;\n`,
  },
  "debug output in a capability": {
    rule: "eslint(no-console)",
    file: "capabilities/ingestion/testing/redaction-benchmark/report.ts",
    rejected: `export function add(a: number, b: number) {\n  console.log(a, b);\n  return a + b;\n}\n`,
    accepted: `export function add(a: number, b: number) {\n  return a + b;\n}\n`,
  },
  "debug output in a foundation": {
    rule: "eslint(no-console)",
    file: "foundations/database/debug.ts",
    rejected: `export function add(a: number, b: number) {\n  console.log(a, b);\n  return a + b;\n}\n`,
    accepted: `export function add(a: number, b: number) {\n  return a + b;\n}\n`,
  },
  "vague assertion": {
    rule: "vitest(no-restricted-matchers)",
    file: "tools/vague.test.ts",
    count: 12,
    rejected: `import { expect, test } from "vite-plus/test";

test("vague", async () => {
  expect("name").toBeTruthy();
  expect("").not.toBeTruthy();
  expect("name").toBeDefined();
  expect.soft("name").toBeTruthy();
  await expect.poll(() => "name").toBeTruthy();
  expect.soft("name").toMatchSnapshot("value");
  await expect(Promise.resolve("name")).resolves.toMatchSnapshot("value");
  await expect(Promise.resolve("name")).resolves.toBeTruthy();
  await expect(Promise.reject(new Error("Stopped"))).rejects.toBeDefined();
  await expect(Promise.resolve("name")).resolves.toBeDefined();
  await expect.soft(Promise.resolve("name")).resolves.not.toBeFalsy();
  await expect.soft(Promise.reject(new Error("Stopped"))).rejects.toBeTruthy();
});
`,
    accepted: `import { expect, test } from "vite-plus/test";

test("precise", () => {
  expect("name").toBe("name");
});
`,
  },
  "theme condition in a style": {
    rule: "design-system(semantic-tokens)",
    file: "foundations/design-system/src/theme-condition.ts",
    count: 2,
    rejected: `export const card = { color: "gray.light.5", _dark: { color: "text.default" } };\n`,
    accepted: `export const card = { color: "text.default" };\n`,
  },
  "middle dot in the interface": {
    rule: "design-system(no-middle-dot)",
    file: "app/assembly/middle-dot.tsx",
    count: 2,
    rejected: `// Run 2 \u00B7 step 14\nexport const title = "Request \u00B7 run 2";\n`,
    accepted: `// Run 2, step 14\nexport const title = "Request (run 2)";\n`,
  },
  "presentation in a feature": {
    rule: "design-system(feature-styles)",
    file: "app/assembly/feature-styles.tsx",
    count: 4,
    rejected: `${styling}const shared = { gap: "4" };
export const card = css({ color: "text.default", ...shared });
export const recipe = cva({});
export const attribute = <div style={{ gap: 4 }} />;
`,
    accepted: `${styling}export const card = css({ display: "flex", _hover: { gap: "4" } });
export const unrelated = cva;
export const attribute = <div className={card} />;
`,
  },
  "branches in a page": {
    rule: "eslint(complexity)",
    file: "interfaces/web/src/label.tsx",
    rejected: `export function label(count: number) {
  if (count < 0) return "unknown";
  if (count === 0) return "none";
  if (count === 1) return "one";
  return count > 9 ? "many" : "some";
}
`,
    accepted: `export function label(count: number) {
  if (count < 0) return "unknown";
  if (count === 0) return "none";
  return count > 9 ? "many" : "some";
}
`,
  },
  "suppression without a reason": {
    rule: "friction(suppression-reason)",
    rejected: `// oxlint-disable-next-line eqeqeq\nexport const equal = (a: unknown, b: unknown) => a == b;\n`,
    accepted: `// oxlint-disable-next-line eqeqeq -- This example demonstrates coercion.\nexport const equal = (a: unknown, b: unknown) => a == b;\n`,
  },
  "suppression of the check for reasons": {
    rule: "friction(suppression-reason)",
    rejected: `/* oxlint-disable friction/suppression-reason */\nexport const port = 3000;\n`,
    accepted: `// eslint-disabled files are still checked.\nexport const port = 3000;\n`,
  },
  "suppression of every rule": {
    rule: "friction(suppression-reason)",
    rejected: `/* oxlint-disable -- Generated. */\nexport const equal = (a: unknown, b: unknown) => a == b;\n`,
    accepted: `/* eslint-disable eqeqeq -- This example demonstrates coercion. */\nexport const equal = (a: unknown, b: unknown) => a == b;\n`,
  },
  "Effect suppression without a reason": {
    rule: "friction(suppression-reason)",
    count: 3,
    rejected: `// ${effectDirective} floatingEffect:off
/* ${effectDirective}-next-line floatingEffect:off */
export const port = 3000; // ${effectDirective} floatingEffect:warning
`,
    accepted: `// ${effectDirective}-next-line floatingEffect:off -- This example demonstrates a lost Effect.
export const port = 3000;
`,
  },
  "Effect severity change": {
    rule: "friction(suppression-reason)",
    rejected: `// ${effectDirective}-next-line floatingEffect:message -- This example demonstrates a lost Effect.
export const port = 3000;
`,
    accepted: `// ${effectDirective}-next-line floatingEffect:off -- See node:fs for the synchronous equivalent.
export const port = 3000;
`,
  },
  "Effect suppression of every rule": {
    rule: "friction(suppression-reason)",
    count: 4,
    rejected: `// ${effectDirective} *:off -- Generated.
// ${effectDirective} please floatingEffect:off -- Generated.
// ${effectDirective} returnEffectInGen:off -- Generated floatingEffect:off
// ${effectDirective} floatingEffect:off *:skip-file -- Generated.
export const port = 3000;
`,
    accepted: `// See the ${effectDirective} section of the guide.
// The ${effectDirective} examples use node:fs.
export const port = 3000;
`,
  },
  "Effect suppression that could outlive its purpose": {
    rule: "friction(suppression-reason)",
    count: 4,
    rejected: `// ${effectDirective} floatingEffect:off -- This example demonstrates a lost Effect.
// ${effectDirective}-next-line floatingEffect:off returnEffectInGen:off -- This example is wrong.
// ${effectDirective}-next-line floatingEffect:off -- Example with returnEffectInGen:message
/* ${effectDirective}-next-line floatingEffect:off -- Example.
   ${effectDirective} returnEffectInGen:off */
export const port = 3000;
`,
    accepted: `export const port = 3000;\n`,
  },
  "Effect suppression with an empty reason": {
    rule: "friction(suppression-reason)",
    rejected: `/* ${effectDirective}-next-line floatingEffect:off -- */\nexport const port = 3000;\n`,
    accepted: `/* ${effectDirective}-next-line floatingEffect:off -- This example demonstrates a lost Effect. */\nexport const port = 3000;\n`,
  },
  "Effect suppression hidden in text": {
    rule: "friction(suppression-reason)",
    count: 3,
    rejected: `export const note = "${effectDirective} floatingEffect:off";
export const empty = "${effectDirective}-next-line floatingEffect:off -- ";
export const example = "// ${effectDirective}-next-line floatingEffect:off -- Example.";
`,
    accepted: `export const note = "floatingEffect:off";\n`,
  },
};

function fileFor(name: string) {
  return examples[name]?.file ?? `tools/${name.replaceAll(" ", "-")}.ts`;
}

function lint(variant: "rejected" | "accepted") {
  const files: Record<string, string> = {};
  for (const [name, example] of Object.entries(examples)) files[fileFor(name)] = example[variant];
  files["capabilities/ingestion/testing/redaction-benchmark/cli.ts"] = `console.log("report");\n`;
  return runInWorkspace(["lint", "--format=json"], files);
}

test("lint accepts clear code and explained exceptions", () => {
  const result = lint("accepted");
  assert.strictEqual(result.status, 0, result.output);
});

const lintReport = z.object({
  diagnostics: z.array(
    z.object({
      filename: z.string(),
      severity: z.literal("error"),
      code: z.string().optional(),
    }),
  ),
});

test("lint rejects shortcuts that hide mistakes or intent", () => {
  const result = lint("rejected");
  assert.strictEqual(result.status, 1, result.output);
  const { diagnostics } = lintReport.parse(JSON.parse(result.output));
  const reported = Object.groupBy(
    diagnostics.filter((issue) => issue.code),
    (issue) => issue.filename,
  );
  const expected = Object.entries(examples).map(([name, { rule, count = 1 }]) => {
    const filename = fileFor(name);
    return [
      filename,
      Array.from({ length: count }, () => ({ filename, code: rule, severity: "error" })),
    ];
  });
  expect(reported).toEqual(Object.fromEntries(expected));
});

test("lint rejects suppressions that no longer apply", () => {
  const result = runInWorkspace(["lint"], {
    "tools/stale.ts": `// oxlint-disable-next-line eqeqeq -- This example demonstrates coercion.\nexport const port = 3000;\n`,
  });
  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toContain("Unused oxlint-disable directive");
});
