import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { assert, expect, onTestFinished, test } from "vite-plus/test";
import { z } from "zod";
import { createHarbor } from "./src/server.ts";

const platform = { teamId: "platform" };
const next = { ...platform, name: "Cycle 14", startDate: "2027-05-17", endDate: "2027-05-28" };

const projectList = z.object({
  projects: z.array(z.object({ name: z.string(), description: z.string() })),
});

const cycle = z.looseObject({ id: z.string().min(1), issueIds: z.array(z.string()) });
const cycleList = z.object({ cycles: z.array(cycle) });

const summary = z.looseObject({
  id: z.string().min(1),
  estimate: z.number(),
  remainingEstimate: z.number(),
});
const issueList = z.object({ issues: z.array(summary) });
const detail = summary.extend({
  description: z.string(),
  status: z.string(),
  cycleIds: z.array(z.string()),
});

async function connect(server = createHarbor().server) {
  const client = new Client({ name: "planner", version: "1" });
  const [planner, harbor] = InMemoryTransport.createLinkedPair();

  await server.connect(harbor);
  await client.connect(planner);
  onTestFinished(() => client.close());

  async function call(name: string, args: Record<string, unknown>) {
    const reply = await client.callTool({ name, arguments: args });
    assert.isNotTrue(reply.isError, JSON.stringify(reply.content));
    return reply.structuredContent;
  }

  return {
    client,

    async listProjects() {
      return projectList.parse(await call("list_projects", platform)).projects;
    },

    async listCycles() {
      return cycleList.parse(await call("list_cycles", platform)).cycles;
    },

    async listIssues(filters: { cycleId?: string; projectId?: string; status?: string } = {}) {
      const result = await call("list_issues", { ...platform, ...filters });
      return issueList.parse(result).issues;
    },

    async getIssue(issueId: string) {
      return detail.parse(await call("get_issue", { issueId }));
    },

    async createCycle(input: typeof next) {
      return cycle.parse(await call("create_cycle", input));
    },

    async addIssues(cycleId: string, issueIds: string[]) {
      return cycle.parse(await call("add_issues_to_cycle", { cycleId, issueIds }));
    },

    async removeIssues(cycleId: string, issueIds: string[]) {
      return cycle.parse(await call("remove_issues_from_cycle", { cycleId, issueIds }));
    },
  };
}

test("a planner can discover the team and simulated date", async () => {
  const { client } = await connect();
  expect(client.getInstructions()).toContain("2027-05-14");

  const result = await client.callTool({ name: "list_teams", arguments: {} });
  expect(result.structuredContent).toEqual({ teams: [{ id: "platform", name: "Platform" }] });
});

test("Platform has four projects and targets a June 1 onboarding launch", async () => {
  const harbor = await connect();

  const projects = await harbor.listProjects();

  expect(projects.map(({ name }) => name).toSorted()).toEqual([
    "Developer experience",
    "Onboarding redesign",
    "Platform reliability",
    "Reporting improvements",
  ]);

  const onboarding = projects.find(({ name }) => name === "Onboarding redesign");
  expect(onboarding?.description).toContain("June 1");
});

test("Platform has two completed cycles and one active cycle", async () => {
  const harbor = await connect();

  const cycles = await harbor.listCycles();

  expect(cycles).toHaveLength(3);
  for (const expected of [
    { name: "Cycle 11", startDate: "2027-04-05", endDate: "2027-04-16", status: "completed" },
    { name: "Cycle 12", startDate: "2027-04-19", endDate: "2027-04-30", status: "completed" },
    { name: "Cycle 13", startDate: "2027-05-03", endDate: "2027-05-14", status: "active" },
  ]) {
    expect(cycles).toContainEqual(expect.objectContaining(expected));
  }
});

function ids(records: { id: string }[]) {
  return records.map(({ id }) => id).toSorted();
}

test("issue listings include completed work and leave descriptions for get_issue", async () => {
  const harbor = await connect();

  const issues = await harbor.listIssues();
  expect(issues).toHaveLength(47);
  for (const issue of issues) expect(issue).not.toHaveProperty("description");
  expect(await harbor.listIssues({ status: "done" })).toHaveLength(18);

  const first = issues[0];
  assert.isDefined(first);
  expect((await harbor.getIssue(first.id)).description).not.toBe("");
});

test("Cycle 13 has four unfinished issues alongside completed work", async () => {
  const harbor = await connect();
  const cycleId = "cycle-13";

  expect(await harbor.listIssues({ cycleId })).toHaveLength(10);

  const started = await harbor.listIssues({ cycleId, status: "in_progress" });
  expect(ids(started)).toEqual(["PLT-32", "PLT-41", "PLT-46"]);

  const todo = await harbor.listIssues({ cycleId, status: "todo" });
  expect(todo).toMatchObject([{ id: "PLT-45", projectId: "onboarding", estimate: 5 }]);
});

test("project and cycle filters intersect even when several issues share a status", async () => {
  const harbor = await connect();

  const issues = await harbor.listIssues({
    cycleId: "cycle-13",
    projectId: "onboarding",
    status: "done",
  });

  expect(ids(issues)).toEqual(["PLT-27", "PLT-31"]);
});

test("the planner can investigate a customer commitment outside the projects", async () => {
  const harbor = await connect();

  const team = await harbor.listIssues();
  expect(team).toContainEqual(expect.objectContaining({ id: "PLT-39", projectId: null }));

  const reporting = await harbor.listIssues({ projectId: "reporting" });
  expect(ids(reporting)).toContain("PLT-37");
  expect(ids(reporting)).not.toContain("PLT-39");

  const issue = await harbor.getIssue("PLT-39");
  expect(issue).toMatchObject({ id: "PLT-39", projectId: null, estimate: 5, cycleIds: [] });
  expect(issue.description).toContain("Customer Success");
});

test.each([
  ["list_projects", { teamId: "unknown" }],
  ["list_issues", { ...platform, projectId: "unknown" }],
  ["list_issues", { ...platform, cycleId: "unknown" }],
  ["list_issues", { ...platform, status: "pending" }],
  ["get_issue", { issueId: "PLT-999" }],
] as const)("rejects an invalid %s query with %j", async (name, args) => {
  const { client } = await connect();
  expect(await client.callTool({ name, arguments: args })).toMatchObject({ isError: true });
});

test("a new cycle starts as an empty draft visible only in its own Run", async () => {
  const harbor = await connect();

  const draft = await harbor.createCycle(next);
  expect(draft).toEqual({ ...next, id: draft.id, status: "draft", issueIds: [] });
  expect(await harbor.listCycles()).toContainEqual(draft);

  const fresh = await connect();
  expect(await fresh.listCycles()).toHaveLength(3);
  expect(await fresh.createCycle(next)).toEqual(draft);
});

test("repeating the same creation request makes two independently editable drafts", async () => {
  const harbor = await connect();

  const first = await harbor.createCycle(next);
  const second = await harbor.createCycle(next);
  expect(second.id).not.toBe(first.id);
  expect(second).toEqual({ ...first, id: second.id });

  await harbor.addIssues(second.id, ["PLT-39"]);
  const cycles = await harbor.listCycles();
  expect(cycles).toContainEqual(first);
  expect(cycles).toContainEqual({ ...second, issueIds: ["PLT-39"] });
});

test.each([
  { name: "  " },
  { teamId: "unknown" },
  { startDate: "2027-02-29" },
  { endDate: "2027-05-16" },
  { status: "active" },
])("rejects invalid cycle input %j without creating a cycle", async (invalid) => {
  const harbor = await connect();
  const before = await harbor.listCycles();

  const reply = await harbor.client.callTool({
    name: "create_cycle",
    arguments: { ...next, ...invalid },
  });

  expect(reply.isError).toBe(true);
  expect(await harbor.listCycles()).toEqual(before);

  const fresh = await connect();
  expect(await harbor.createCycle(next)).toEqual(await fresh.createCycle(next));
});

test("adding issues returns the updated draft and ignores duplicates and retries", async () => {
  const harbor = await connect();
  const draft = await harbor.createCycle(next);
  const issues = ["PLT-41", "PLT-39", "PLT-39"];

  const added = await harbor.addIssues(draft.id, issues);

  expect(added).toEqual({ ...draft, issueIds: ["PLT-41", "PLT-39"] });
  expect(await harbor.addIssues(draft.id, issues)).toEqual(added);
});

test("removing issues returns the updated draft on the first request and on retry", async () => {
  const harbor = await connect();
  const draft = await harbor.createCycle(next);
  await harbor.addIssues(draft.id, ["PLT-41", "PLT-39"]);

  const removed = await harbor.removeIssues(draft.id, ["PLT-41"]);

  expect(removed).toEqual({ ...draft, issueIds: ["PLT-39"] });
  expect(await harbor.removeIssues(draft.id, ["PLT-41"])).toEqual(removed);
  expect(ids(await harbor.listIssues({ cycleId: draft.id }))).toEqual(["PLT-39"]);
});

test("retrying draft edits preserves the current cycle and the issue's status", async () => {
  const harbor = await connect();
  const draft = await harbor.createCycle(next);

  await harbor.addIssues(draft.id, ["PLT-41"]);
  await harbor.addIssues(draft.id, ["PLT-41"]);
  const issue = await harbor.getIssue("PLT-41");
  expect(issue.status).toBe("in_progress");
  expect(issue.cycleIds.toSorted()).toEqual(["cycle-13", draft.id].toSorted());

  await harbor.removeIssues(draft.id, ["PLT-41"]);
  await harbor.removeIssues(draft.id, ["PLT-41"]);
  expect(await harbor.getIssue("PLT-41")).toMatchObject({
    status: "in_progress",
    cycleIds: ["cycle-13"],
  });
});

test.each(["add_issues_to_cycle", "remove_issues_from_cycle"])(
  "%s rejects invalid batches and protects existing cycles",
  async (name) => {
    const harbor = await connect();
    const draft = await harbor.createCycle(next);
    await harbor.addIssues(draft.id, ["PLT-41"]);
    const before = await harbor.listCycles();

    const edit = (cycleId: string, issueIds: string[]) =>
      harbor.client.callTool({ name, arguments: { cycleId, issueIds } });

    expect((await edit("cycle-11", ["PLT-11", "PLT-41"])).isError).toBe(true);
    expect((await edit("cycle-13", ["PLT-41", "PLT-39"])).isError).toBe(true);
    expect((await edit("cycle-99", ["PLT-41"])).isError).toBe(true);
    expect((await edit(draft.id, [])).isError).toBe(true);

    const invalid = await edit(draft.id, ["PLT-41", "PLT-39", "PLT-999"]);
    expect(invalid.isError).toBe(true);
    expect(invalid.content).toEqual([{ type: "text", text: "Unknown issue: PLT-999" }]);

    expect(await harbor.listCycles()).toEqual(before);
  },
);

test("the harness can inspect resulting state independently without altering a Run", async () => {
  const { server, snapshot } = createHarbor();
  const harbor = await connect(server);
  const draft = await harbor.createCycle(next);
  await harbor.addIssues(draft.id, ["PLT-39"]);

  const state = snapshot();
  const saved = state.cycles.find(({ id }) => id === draft.id);
  assert.isDefined(saved);
  expect(saved).toEqual({ ...draft, issueIds: ["PLT-39"] });

  saved.issueIds.push("PLT-41");
  state.cycles.pop();

  const fresh = snapshot();
  expect(fresh.cycles).toHaveLength(4);
  expect(fresh.cycles).toContainEqual({ ...draft, issueIds: ["PLT-39"] });
});

test("each seeded issue belongs to the team and its referenced project and cycles exist", () => {
  const state = createHarbor().snapshot();

  const issueIds = new Set(state.issues.map((issue) => issue.id));
  expect(issueIds.size).toBe(47);

  const projects = new Set([null, ...state.projects.map((entry) => entry.id)]);
  for (const issue of state.issues) {
    expect(issue.teamId).toBe(state.team.id);
    expect(projects.has(issue.projectId)).toBe(true);
    expect(issue.description.trim()).not.toBe("");
  }

  for (const entry of state.cycles) {
    expect(new Set(entry.issueIds).size).toBe(entry.issueIds.length);
    for (const id of entry.issueIds) expect(issueIds.has(id)).toBe(true);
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
    const harbor = await connect();
    const issues = await harbor.listIssues();
    const points = { id, estimate, remainingEstimate };

    expect(await harbor.getIssue(id)).toMatchObject(points);
    expect(issues.find((issue) => issue.id === id)).toMatchObject(points);
  },
);
