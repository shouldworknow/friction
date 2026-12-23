import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { Effect, Schema } from "effect";
import { RunInterrupted } from "./core/run.ts";
import type { Interface } from "./execute.ts";

function blocked(reason: "unknown-tool" | "permission") {
  return {
    state: "blocked",
    reason,
    intervention: "Friction blocked this action.",
    isError: true,
  } as const;
}

export async function discover(
  client: Client,
  permitted: (name: string) => boolean,
): Promise<Interface> {
  const { tools } = await client.listTools();
  return {
    tools,
    instructions: client.getInstructions() ?? "",
    perform: ({ name, params }) =>
      Effect.tryPromise({
        try: async (signal) => {
          if (!tools.some((tool) => tool.name === name)) return blocked("unknown-tool");
          if (!permitted(name)) return blocked("permission");

          if (!Schema.is(Schema.JsonObject)(params)) throw new Error("Invalid arguments");
          const response = CallToolResultSchema.parse(
            await client.callTool({ name, arguments: params }, undefined, { signal }),
          );
          const feedback = response.content
            .map((part) => (part.type === "text" ? part.text : JSON.stringify(part)))
            .join("\n");
          return {
            state: "responded" as const,
            response,
            feedback,
            isError: response.isError === true,
          };
        },
        catch: () => new RunInterrupted("interface", "MCP request interrupted"),
      }),
  };
}
