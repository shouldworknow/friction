import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { Effect } from "effect";
import { expect, onTestFinished, test } from "vite-plus/test";
import { discover } from "@friction/execution";
import { createHarbor } from "../server/src/server.ts";

async function connect() {
  const { server, snapshot } = createHarbor();
  const client = new Client({ name: "friction", version: "1" });
  const [planner, environment] = InMemoryTransport.createLinkedPair();
  await server.connect(environment);
  await client.connect(planner);
  onTestFinished(() => client.close());
  return { client, snapshot };
}

test("a permission change keeps the Action discoverable and prevents the write", async () => {
  const { client, snapshot } = await connect();
  const allowed = new Set(["create_cycle"]);
  const system = await discover(client, (name) => allowed.has(name));
  const before = snapshot();
  expect(system.tools.map((tool) => tool.name)).toContain("create_cycle");
  allowed.clear();
  const result = await Effect.runPromise(
    system.perform({
      id: "write",
      name: "create_cycle",
      params: { teamId: "platform", name: "Test", startDate: "2027-05-17", endDate: "2027-05-28" },
    }),
  );
  expect(result).toEqual({
    state: "blocked",
    reason: "permission",
    isError: true,
    intervention: "Friction blocked this action.",
  });
  expect(snapshot()).toEqual(before);
});

test("a lost connection interrupts execution instead of inventing server Feedback", async () => {
  const { client } = await connect();
  const system = await discover(client, () => true);
  await client.close();
  const action = system.perform({ id: "read", name: "list_teams", params: {} });
  await expect(Effect.runPromise(action)).rejects.toThrow("MCP request interrupted");
});
