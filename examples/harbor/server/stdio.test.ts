import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { z } from "zod";
import { expect, onTestFinished, test } from "vite-plus/test";

const cycle = {
  teamId: "platform",
  name: "Cycle 14",
  startDate: "2027-05-17",
  endDate: "2027-05-28",
};
const issueIds = ["PLT-32", "PLT-37", "PLT-39", "PLT-41", "PLT-43", "PLT-45", "PLT-48", "PLT-52"];

const readCycle = z.object({ id: z.string().min(1) });
const readIssues = z.object({
  issues: z.array(
    z.object({ id: z.string(), estimate: z.number(), remainingEstimate: z.number() }),
  ),
});

async function startHarbor() {
  const client = new Client({ name: "planner", version: "1" });
  onTestFinished(() => client.close());
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [`${import.meta.dirname}/src/stdio.ts`],
    }),
  );
  return client;
}

test("a stdio client can discover the planning tools", async () => {
  const client = await startHarbor();

  const { tools } = await client.listTools();

  expect(tools.map((tool) => tool.name).toSorted()).toEqual([
    "add_issues_to_cycle",
    "create_cycle",
    "get_issue",
    "list_cycles",
    "list_issues",
    "list_projects",
    "list_teams",
    "remove_issues_from_cycle",
  ]);
});

test("a stdio client can save a draft and read back its workload", async () => {
  const client = await startHarbor();

  const created = await client.callTool({ name: "create_cycle", arguments: cycle });
  const { id: cycleId } = readCycle.parse(created.structuredContent);
  const updated = await client.callTool({
    name: "add_issues_to_cycle",
    arguments: { cycleId, issueIds },
  });
  expect(updated.structuredContent).toMatchObject({ status: "draft", issueIds });

  const assigned = await client.callTool({
    name: "list_issues",
    arguments: { teamId: cycle.teamId, cycleId },
  });
  const { issues } = readIssues.parse(assigned.structuredContent);
  expect(issues.map((issue) => issue.id).toSorted()).toEqual(issueIds);
  expect(issues.reduce((total, issue) => total + issue.estimate, 0)).toBe(32);
  expect(issues.reduce((total, issue) => total + issue.remainingEstimate, 0)).toBe(29);
});

test("clients that only read text receive the same issues", async () => {
  const client = await startHarbor();

  const reply = await client.callTool({
    name: "list_issues",
    arguments: { teamId: cycle.teamId },
  });

  expect(readIssues.parse(reply.structuredContent).issues).toHaveLength(47);
  expect(reply.content).toEqual([{ type: "text", text: JSON.stringify(reply.structuredContent) }]);
});
