import { expect, test } from "vite-plus/test";
import { request } from "./codex.ts";
import { conditions, type Condition } from "./conditions.ts";
import type { Workspace } from "./workspace.ts";

const question = "How did it go?";
const workspace: Workspace = {
  url: "http://127.0.0.1:5555/mcp",
  token: "private",
  skill: "Only the skill condition gets these instructions.",
  records: [
    {
      ref: "example.R1",
      kind: "request",
      position: 1,
      sourceId: "example",
      content: "Find my ticket.",
    },
  ],
};

function conditionsWhere(matches: (sent: { prompt: string; options: string }) => boolean) {
  return conditions.filter((condition) => matches(send(condition)));
}

function send(condition: Condition) {
  const { args, prompt } = request(condition, question, workspace);
  return { prompt, options: args.join(" ") };
}

test("only the skill condition gets the Investigation skill", () => {
  expect(conditionsWhere(({ prompt }) => prompt.includes(workspace.skill))).toEqual(["skill"]);
});

test("only the transcript condition gets the Records in its prompt", () => {
  expect(conditionsWhere(({ prompt }) => prompt.includes("Find my ticket."))).toEqual([
    "transcript",
  ]);
});

test("only the files condition is told about the JSONL files", () => {
  expect(conditionsWhere(({ prompt }) => prompt.includes("JSONL"))).toEqual(["files"]);
});

test("only the files condition can use the shell", () => {
  const withoutShell = conditionsWhere(({ options }) => options.includes("--disable shell_tool"));

  expect(withoutShell).toEqual(["transcript", "mcp", "skill"]);
});

test("only the mcp and skill conditions connect to Friction", () => {
  expect(conditionsWhere(({ options }) => options.includes(workspace.url))).toEqual([
    "mcp",
    "skill",
  ]);
});

test("Codex must connect to Friction and reads the credential from its environment", () => {
  const { args } = request("mcp", question, workspace);

  expect(args).toEqual(
    expect.arrayContaining([
      `mcp_servers.friction.url="${workspace.url}"`,
      'mcp_servers.friction.bearer_token_env_var="FRICTION_EVAL_TOKEN"',
      "mcp_servers.friction.required=true",
    ]),
  );
});

test.each(conditions)("the %s condition can't change files or search the web", (condition) => {
  const { options } = send(condition);

  expect(options).toContain("--sandbox read-only");
  expect(options).toContain('web_search="disabled"');
});

test.each(conditions)("the %s condition ignores the developer's own setup", (condition) => {
  const { options } = send(condition);

  expect(options).toContain("--ignore-user-config");
  for (const feature of ["memories", "apps", "plugins", "multi_agent"]) {
    expect(options).toContain(`--disable ${feature}`);
  }
});

test.each(conditions)("the %s condition asks the developer's question", (condition) => {
  expect(send(condition).prompt).toContain(question);
});

test.each(conditions)("the %s condition keeps the credential out of the request", (condition) => {
  const { prompt, options } = send(condition);

  expect(prompt).not.toContain(workspace.token);
  expect(options).not.toContain(workspace.token);
});
