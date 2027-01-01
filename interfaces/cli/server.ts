import type { Access, Developer } from "@friction/access";
import { logUnexpected } from "@friction/diagnostics";
import { Effect, Layer, Option, Schema } from "effect";
import { HttpRouter, type HttpServerRequest, HttpServerResponse as Response } from "effect/http";
import { accessRoute } from "./access/server.ts";
import { analysesRoute } from "./analyze/server.ts";
import { importRoute, type Imports } from "./import/server.ts";
import { investigationsRoute } from "./investigations/server.ts";
import { openRoute, type LetBrowserIn } from "./open/server.ts";
import { recordsRoute } from "./records/server.ts";
import type { Route } from "./routes.ts";
import { sourcesRoute } from "./sources/server.ts";
import { workspacesRoute } from "./workspaces/server.ts";

interface Options {
  acceptRequest: (request: HttpServerRequest.HttpServerRequest) => boolean;
  authenticate: Access["authenticateDeveloper"];
  grants: Access["grants"];
  imports: Imports;
  /** Issues what one browser needs to be let in. */
  letBrowserIn: LetBrowserIn;
  /** Where this server keeps its own files, which no analyst may read. */
  hidden: readonly string[];
}

export function cliRoutes(options: Options) {
  return Layer.mergeAll(
    developerRoute(options, workspacesRoute),
    developerRoute(options, sourcesRoute),
    developerRoute(options, recordsRoute),
    developerRoute(options, analysesRoute(options.hidden)),
    developerRoute(options, investigationsRoute),
    developerRoute(options, importRoute(options.imports)),
    developerRoute(options, accessRoute(options.grants)),
    developerRoute(options, openRoute(options.letBrowserIn)),
  );
}

/** Refuses with an explanation. A failure that the CLI explains is sent as `failure` instead. */
function refuse(status: number, error: string) {
  return Response.jsonUnsafe({ error }, { status });
}

const unexpected =
  "Friction failed unexpectedly. Look for the error in the terminal that runs the server.";

const unreadable =
  "Could not read the request. Friction and the CLI may be different versions. Restart the server and retry.";

function developerRoute<Failure>(
  { acceptRequest, authenticate }: Options,
  { path: endpoint, failure, read }: Route<Failure>,
) {
  const isExpected = Schema.is(failure);
  const encodeFailure = Schema.encodeSync(failure);

  const answer = Effect.fn(function* (
    { headers }: HttpServerRequest.HttpServerRequest,
    developer: Developer,
  ) {
    if (headers["content-type"] !== "application/json") return refuse(415, "Expected JSON.");
    const asked = yield* Effect.option(read);
    if (Option.isNone(asked)) return refuse(400, unreadable);

    const operation = `${endpoint.replace("/api/", "")}.${asked.value.action}`;
    return yield* asked.value.answer(developer).pipe(
      logUnexpected(operation, isExpected),
      Effect.match({
        onSuccess: (result) =>
          Response.jsonUnsafe(result, { headers: { "cache-control": "no-store" } }),
        onFailure: (error) =>
          isExpected(error)
            ? Response.jsonUnsafe({ failure: encodeFailure(error) }, { status: 400 })
            : refuse(500, unexpected),
      }),
      Effect.catchDefect(() => Effect.succeed(refuse(500, unexpected))),
    );
  });

  return HttpRouter.add("POST", endpoint, (request) =>
    Effect.gen(function* () {
      if (!acceptRequest(request)) return refuse(403, "Invalid local request.");
      return yield* authenticate(request.headers["authorization"], (developer) =>
        answer(request, developer),
      );
    }).pipe(
      Effect.catchTag("DeveloperNotAuthenticated", () =>
        Effect.succeed(refuse(401, "Developer credential required.")),
      ),
      // The router's own types would let an unhandled failure through.
      Effect.satisfiesErrorType<never>(),
    ),
  );
}
