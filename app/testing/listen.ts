import { once } from "node:events";
import type { Server } from "node:http";

export async function listen(server: Server, host = "127.0.0.1") {
  server.listen(0, host);
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing test port.");
  return address.port;
}
