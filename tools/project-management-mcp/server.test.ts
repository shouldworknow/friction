import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { expect, onTestFinished, test } from "vite-plus/test";
import { createHarbor } from "./src/server.ts";

async function connect(server = createHarbor().server) {
  const client = new Client({ name: "planner", version: "1" });
  const [planner, harbor] = InMemoryTransport.createLinkedPair();
  await server.connect(harbor);
  await client.connect(planner);
  onTestFinished(() => client.close());
  return client;
}

test("a planner can discover the team and simulated date", async () => {
  const client = await connect();
  expect(client.getInstructions()).toContain("2027-05-14");
  const result = await client.callTool({ name: "list_teams", arguments: {} });
  expect(result.structuredContent).toEqual({ teams: [{ id: "platform", name: "Platform" }] });
});

const platform = { teamId: "platform" };

test("the Platform team has four projects and three cycles of work", async () => {
  const client = await connect();
  const projects = await client.callTool({ name: "list_projects", arguments: platform });
  expect(projects.structuredContent).toMatchObject({
    projects: [
      { name: "Onboarding redesign" },
      { name: "Reporting improvements" },
      { name: "Platform reliability" },
      { name: "Developer experience" },
    ],
  });
  expect(JSON.stringify(projects.structuredContent)).toContain("June 1");
  const cycles = await client.callTool({ name: "list_cycles", arguments: platform });
  expect(cycles.structuredContent).toMatchObject({
    cycles: [
      { name: "Cycle 11", startDate: "2027-04-05", endDate: "2027-04-16", status: "completed" },
      { name: "Cycle 12", startDate: "2027-04-19", endDate: "2027-04-30", status: "completed" },
      { name: "Cycle 13", startDate: "2027-05-03", endDate: "2027-05-14", status: "active" },
    ],
  });
});

test("Cycle 13 has four unfinished issues alongside completed work", async () => {
  const client = await connect();
  const all = await client.callTool({ name: "list_issues", arguments: platform });
  expect(all.structuredContent).toHaveProperty("issues.length", 47);
  const completed = await client.callTool({
    name: "list_issues",
    arguments: { ...platform, status: "done" },
  });
  expect(completed.structuredContent).toHaveProperty("issues.length", 18);
  const active = { ...platform, cycleId: "cycle-13" };
  const current = await client.callTool({ name: "list_issues", arguments: active });
  expect(current.structuredContent).toHaveProperty("issues.length", 10);
  const inProgress = await client.callTool({
    name: "list_issues",
    arguments: { ...active, status: "in_progress" },
  });
  expect(inProgress.structuredContent).toMatchObject({
    issues: [{ id: "PLT-32" }, { id: "PLT-41" }, { id: "PLT-46" }],
  });
  const todo = await client.callTool({
    name: "list_issues",
    arguments: { ...active, status: "todo", projectId: "onboarding" },
  });
  expect(todo.structuredContent).toMatchObject({ issues: [{ id: "PLT-45", estimate: 5 }] });
});

test("the planner can investigate a customer commitment outside the projects", async () => {
  const client = await connect();
  const detail = await client.callTool({ name: "get_issue", arguments: { issueId: "PLT-39" } });
  expect(JSON.stringify(detail.structuredContent)).toContain("Customer Success");
  expect(detail.structuredContent).toMatchObject({
    id: "PLT-39",
    projectId: null,
    estimate: 5,
    cycleIds: [],
  });
});

test.each([
  ["list_projects", { teamId: "unknown" }],
  ["list_issues", { ...platform, projectId: "unknown" }],
  ["list_issues", { ...platform, cycleId: "unknown" }],
  ["list_issues", { ...platform, status: "pending" }],
  ["get_issue", { issueId: "PLT-999" }],
] as const)("rejects an invalid %s query with %j", async (name, args) => {
  const client = await connect();
  expect(await client.callTool({ name, arguments: args })).toMatchObject({ isError: true });
});

const next = { ...platform, name: "Cycle 14", startDate: "2027-05-17", endDate: "2027-05-28" };

async function createDraft(client: Client) {
  const created = await client.callTool({ name: "create_cycle", arguments: next });
  expect(created.structuredContent).toEqual({
    ...next,
    id: "cycle-14",
    status: "draft",
    issueIds: [],
  });
}

test("a draft is visible only in its own Run", async () => {
  const client = await connect();
  await createDraft(client);
  const updated = await client.callTool({ name: "list_cycles", arguments: platform });
  expect(updated.structuredContent).toHaveProperty("cycles.3.name", "Cycle 14");
  const fresh = await connect();
  const original = await fresh.callTool({ name: "list_cycles", arguments: platform });
  expect(original.structuredContent).toHaveProperty("cycles.length", 3);
});

test.each([
  { name: "  " },
  { teamId: "unknown" },
  { startDate: "2027-02-29" },
  { endDate: "2027-05-16" },
  { status: "active" },
])("rejects invalid cycle input %j without creating a cycle", async (invalid) => {
  const client = await connect();
  const reply = await client.callTool({ name: "create_cycle", arguments: { ...next, ...invalid } });
  expect(reply.isError).toBe(true);
  await createDraft(client);
});

const draftId = "cycle-14";

test("draft edits preserve the current cycle and the issue's status", async () => {
  const client = await connect();
  await createDraft(client);
  const add = {
    name: "add_issues_to_cycle",
    arguments: { cycleId: draftId, issueIds: ["PLT-41", "PLT-39", "PLT-39"] },
  };
  await client.callTool(add);
  const retried = await client.callTool(add);
  expect(retried.structuredContent).toMatchObject({
    status: "draft",
    issueIds: ["PLT-41", "PLT-39"],
  });
  const issue = await client.callTool({ name: "get_issue", arguments: { issueId: "PLT-41" } });
  expect(issue.structuredContent).toMatchObject({
    status: "in_progress",
    cycleIds: ["cycle-13", draftId],
  });

  const remove = {
    name: "remove_issues_from_cycle",
    arguments: { cycleId: draftId, issueIds: ["PLT-41"] },
  };
  await client.callTool(remove);
  const removed = await client.callTool(remove);
  expect(removed.structuredContent).toMatchObject({ issueIds: ["PLT-39"] });
  const unchanged = await client.callTool({ name: "get_issue", arguments: { issueId: "PLT-41" } });
  expect(unchanged.structuredContent).toMatchObject({
    status: "in_progress",
    cycleIds: ["cycle-13"],
  });
  const assigned = await client.callTool({
    name: "list_issues",
    arguments: { ...platform, cycleId: draftId },
  });
  expect(assigned.structuredContent).toMatchObject({ issues: [{ id: "PLT-39" }] });
});

test.each(["add_issues_to_cycle", "remove_issues_from_cycle"])(
  "%s rejects invalid batches and protects existing cycles",
  async (name) => {
    const client = await connect();
    await createDraft(client);
    await client.callTool({
      name: "add_issues_to_cycle",
      arguments: { cycleId: draftId, issueIds: ["PLT-41"] },
    });
    const list = { name: "list_cycles", arguments: platform };
    const before = await client.callTool(list);
    const edit = (cycleId: string, issueIds: string[]) =>
      client.callTool({ name, arguments: { cycleId, issueIds } });
    expect((await edit("cycle-11", ["PLT-11", "PLT-41"])).isError).toBe(true);
    expect((await edit("cycle-13", ["PLT-41", "PLT-39"])).isError).toBe(true);
    expect((await edit("cycle-99", ["PLT-41"])).isError).toBe(true);
    expect((await edit(draftId, [])).isError).toBe(true);
    const invalid = await edit(draftId, ["PLT-41", "PLT-39", "PLT-999"]);
    expect(invalid.isError).toBe(true);
    expect(invalid.content).toEqual([{ type: "text", text: "Unknown issue: PLT-999" }]);
    expect(await client.callTool(list)).toEqual(before);
  },
);

test("the harness can inspect resulting state independently without altering a Run", async () => {
  const harbor = createHarbor();
  const client = await connect(harbor.server);
  await createDraft(client);
  await client.callTool({
    name: "add_issues_to_cycle",
    arguments: { cycleId: draftId, issueIds: ["PLT-39"] },
  });
  const state = harbor.snapshot();
  expect(state.cycles.at(-1)).toEqual({
    ...next,
    id: draftId,
    status: "draft",
    issueIds: ["PLT-39"],
  });
  state.cycles.pop();
  expect(harbor.snapshot().cycles).toHaveLength(4);
});

test("project and cycle filters intersect even when several issues share a status", async () => {
  const client = await connect();
  const result = await client.callTool({
    name: "list_issues",
    arguments: { ...platform, cycleId: "cycle-13", projectId: "onboarding", status: "done" },
  });
  expect(result.structuredContent).toMatchObject({ issues: [{ id: "PLT-27" }, { id: "PLT-31" }] });
});

test("each seeded issue belongs to the team and its referenced project and cycles exist", () => {
  const state = createHarbor().snapshot();
  const ids = new Set(state.issues.map((issue) => issue.id));
  expect(ids.size).toBe(47);
  const projects = new Set([null, ...state.projects.map((project) => project.id)]);
  for (const issue of state.issues) {
    expect(issue.teamId).toBe(state.team.id);
    expect(projects.has(issue.projectId)).toBe(true);
    expect(issue.description.trim()).not.toBe("");
  }
  for (const cycle of state.cycles) {
    expect(new Set(cycle.issueIds).size).toBe(cycle.issueIds.length);
    for (const id of cycle.issueIds) expect(ids.has(id)).toBe(true);
  }
});

test.each([
  ["PLT-32", 5, 3],
  ["PLT-41", 3, 2],
  ["PLT-46", 5, 2],
  ["PLT-45", 5, 5],
  ["PLT-39", 5, 5],
  ["PLT-27", 5, 0],
] as const)(
  "summaries and details agree on original and remaining points for %s",
  async (id, estimate, remainingEstimate) => {
    const client = await connect();
    const summary = await client.callTool({ name: "list_issues", arguments: platform });
    const detail = await client.callTool({ name: "get_issue", arguments: { issueId: id } });
    const points = { id, estimate, remainingEstimate };
    expect(detail.structuredContent).toMatchObject(points);
    expect(summary.structuredContent).toHaveProperty(
      "issues",
      expect.arrayContaining([expect.objectContaining(points)]),
    );
  },
);
