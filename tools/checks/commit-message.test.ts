import { spawnSync } from "node:child_process";
import { expect, test } from "vite-plus/test";

function lint(message: string, context: "commit" | "title") {
  const env = { ...process.env };
  if (context === "commit") env["FRICTION_LOCAL_COMMIT"] = "1";
  else delete env["FRICTION_LOCAL_COMMIT"];

  const result = spawnSync("./node_modules/.bin/commitlint", {
    input: message,
    encoding: "utf8",
    env,
  });
  if (result.error) throw result.error;
  return { status: result.status, output: result.stdout + result.stderr };
}

test.each(["fixup! feat: add hooks", "squash! fix: test", "wip: save progress"])(
  "allows %s only as a local checkpoint",
  (message) => {
    expect(lint(message, "commit").status).toBe(0);

    const title = lint(message, "title");
    expect(title.status).toBe(1);
    expect(title.output).toContain("type-");
  },
);

test("accepts Renovate titles", () => {
  expect(lint("chore(deps): update GitHub Actions", "title").status).toBe(0);
});

test("preserves product names in subjects", () => {
  expect(lint("docs: GitHub Actions", "title").status).toBe(0);
});

test("rejects untyped commits", () => {
  const commit = lint("missing type", "commit");
  expect(commit.status).toBe(1);
  expect(commit.output).toContain("type-empty");
});
