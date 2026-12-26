import type { Server } from "node:http";
import { createServer } from "node:net";
import { Effect } from "effect";

const missing = new Set(["EAFNOSUPPORT", "EADDRNOTAVAIL"]);

/**
 * Also takes connections to `::1`, which browsers try before 127.0.0.1 for a name that ends in
 * `.localhost`. Another user's server could otherwise answer there. Fails if one already does.
 */
export const listenOnIPv6 = (server: Server, port: number) =>
  Effect.acquireRelease(
    Effect.callback<ReturnType<typeof createServer>, NodeJS.ErrnoException>((resume) => {
      const other = createServer((socket) => server.emit("connection", socket));
      other.once("error", (error: NodeJS.ErrnoException) =>
        resume(missing.has(error.code ?? "") ? Effect.succeed(other) : Effect.fail(error)),
      );
      other.listen({ host: "::1", port }, () => resume(Effect.succeed(other)));
    }),
    (other) => Effect.sync(() => other.close()),
  );
