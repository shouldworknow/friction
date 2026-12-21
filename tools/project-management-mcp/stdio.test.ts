import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { z } from "zod";
import { expect, test } from "vite-plus/test";

test("a stdio client can discover the planning tools and read back a draft", async () => {
  const client = new Client({ name: "planner", version: "1" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [`${import.meta.dirname}/src/stdio.ts`],
  });

  try {
    await client.connect(transport);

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

    const teamId = "platform";
    const created = await client.callTool({
      name: "create_cycle",
      arguments: { teamId, name: "Cycle 14", startDate: "2027-05-17", endDate: "2027-05-28" },
    });
    const { id: cycleId } = z.object({ id: z.string().min(1) }).parse(created.structuredContent);

    const issueIds = [
      "PLT-41",
      "PLT-45",
      "PLT-48",
      "PLT-52",
      "PLT-37",
      "PLT-39",
      "PLT-32",
      "PLT-43",
    ];
    const updated = await client.callTool({
      name: "add_issues_to_cycle",
      arguments: { cycleId, issueIds },
    });
    expect(updated.structuredContent).toMatchObject({ status: "draft", issueIds });

    const assigned = await client.callTool({ name: "list_issues", arguments: { teamId, cycleId } });
    const { issues } = z
      .object({
        issues: z.array(
          z.object({ id: z.string(), estimate: z.number(), remainingEstimate: z.number() }),
        ),
      })
      .parse(assigned.structuredContent);

    expect(issues.map((issue) => issue.id).toSorted()).toEqual(issueIds.toSorted());
    expect(issues.reduce((total, issue) => total + issue.estimate, 0)).toBe(32);
    expect(issues.reduce((total, issue) => total + issue.remainingEstimate, 0)).toBe(29);

    expect(assigned.content).toEqual([
      { type: "text", text: JSON.stringify(assigned.structuredContent) },
    ]);
  } finally {
    await client.close();
  }
});
