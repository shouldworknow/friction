import { assert, expect, test, vi } from "vite-plus/test";
import { runInWorkspace, verifyWorkspace } from "./testing.ts";

// Let each subprocess report its own 15-second timeout first on cold CI workers.
vi.setConfig({ testTimeout: 20_000 });

const manifest = `{
  "name": "@friction/analysis",
  "type": "module",
  "exports": {
    ".": "./index.ts"
  },
  "dependencies": {
    "effect": "catalog:"
  }
}
`;

function capability(code: string) {
  return {
    "capabilities/analysis/package.json": manifest,
    "capabilities/analysis/index.ts": `import { Effect } from "effect";

const save = (id: string) => (id ? Effect.void : Effect.fail("Missing ID"));

${code}`,
  };
}

const check = [
  "exec",
  "effect-tsgo",
  "diagnostics",
  "--project",
  "tsconfig.json",
  "--strict",
  "--severity",
  "error,warning",
];

test.each([
  [
    "a lost Effect",
    "floatingEffect",
    `export const run = Effect.gen(function* () {
  save("a");
  yield* save("b");
});
`,
  ],
  [
    "a nested Effect",
    "returnEffectInGen",
    `export const run = Effect.gen(function* () {
  yield* save("a");
  return Effect.succeed("b");
});
`,
  ],
  [
    "a catch that never sees the failure",
    "tryCatchInEffectGen",
    `export const run = Effect.gen(function* () {
  try {
    yield* save("a");
  } catch {
    yield* save("b");
  }
});
`,
  ],
  [
    "a failure without a cause",
    "effectTryWithoutCatch",
    `export const run = Effect.andThen(save("a"), Effect.try(() => JSON.stringify("b")));
`,
  ],
  [
    "a promise nobody awaits",
    "lazyPromiseInEffectSync",
    `export const run = Effect.andThen(save("a"), Effect.sync(() => Promise.resolve("b")));
`,
  ],
])("Effect checks reject %s", (_, rule, code) => {
  const result = runInWorkspace(check, capability(code));
  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toContain(rule);
});

test("Effect checks accept Effects that run and explain their failures", () => {
  const result = runInWorkspace(
    check,
    capability(`export const run = Effect.gen(function* () {
  yield* save("a");
  const text = yield* Effect.try({
    try: () => JSON.stringify("b"),
    catch: () => "Cannot encode the value.",
  });
  if (text === "") yield* Effect.fail(new Error("Missing text."));
  return yield* Effect.promise(() => Promise.resolve(text));
});
`),
  );
  assert.strictEqual(result.status, 0, result.output);
});

// Assembled so that the checks do not apply it to this file.
const directive = ["@effect", "diagnostics", "next", "line"].join("-");
const suppression = `  // ${directive} floatingEffect:off -- This example demonstrates a lost Effect.`;

test("Effect checks accept an explained suppression", () => {
  const result = runInWorkspace(
    check,
    capability(`export const run = Effect.gen(function* () {
${suppression}
  save("a");
  yield* save("b");
});
`),
  );
  assert.strictEqual(result.status, 0, result.output);
});

test("verification stops on a lost Effect", () => {
  const result = verifyWorkspace(
    capability(`export const run = Effect.gen(function* () {
  save("a");
  yield* save("b");
});
`),
  );
  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toContain("floatingEffect");
  expect(result.output).not.toContain("$ fallow");
});

test("verification stops on a suppression that no longer applies", () => {
  const result = verifyWorkspace(
    capability(`export const run = Effect.gen(function* () {
${suppression}
  yield* save("b");
});
`),
  );
  assert.strictEqual(result.status, 1, result.output);
  expect(result.output).toContain("directive has no effect");
  expect(result.output).not.toContain("$ fallow");
});
