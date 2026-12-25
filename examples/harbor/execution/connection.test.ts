import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { Effect } from "effect";
import { expect, onTestFinished, test } from "vite-plus/test";
import { discover } from "@friction/execution";
import { createHarbor } from "../server/src/server.ts";

async function connect() {
  const { server } = createHarbor();
  const client = new Client({ name: "friction", version: "1" });
  const [planner, environment] = InMemoryTransport.createLinkedPair();
  await server.connect(environment);
  await client.connect(planner);
  onTestFinished(() => client.close());
  return client;
}

test("a lost connection interrupts execution instead of inventing server Feedback", async () => {
  const client = await connect();
  const system = await discover(client);
  await client.close();
  const action = system.perform("list_teams", {});
  await expect(Effect.runPromise(action)).rejects.toThrow("MCP request interrupted");
});
