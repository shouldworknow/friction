import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createHarbor } from "./server.ts";

await createHarbor().server.connect(new StdioServerTransport());
