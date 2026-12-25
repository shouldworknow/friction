import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { Effect } from "effect";
import { RunInterrupted } from "../core/run.ts";
import type { Interface } from "./execute.ts";

export async function discover(client: Client): Promise<Interface> {
  const { tools } = await client.listTools();
  return {
    tools,
    instructions: client.getInstructions() ?? "",
    perform: (name, params) =>
      Effect.tryPromise({
        try: async (signal) => {
          const response = CallToolResultSchema.parse(
            await client.callTool({ name, arguments: params }, undefined, { signal }),
          );
          const feedback = response.content
            .map((part) => (part.type === "text" ? part.text : JSON.stringify(part)))
            .join("\n");
          return { state: "responded", response, feedback, isError: response.isError === true };
        },
        catch: () => new RunInterrupted("interface", "MCP request interrupted"),
      }),
  };
}
