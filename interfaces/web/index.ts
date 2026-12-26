import { Effect, Layer } from "effect";
import { HttpRouter, HttpServerRequest, HttpServerResponse as Response } from "effect/http";
import type { BrowserAccess } from "./browser-access.ts";
import type { WebData } from "./contract.ts";
import type { Pages } from "./pages.ts";
import { plainPage } from "./plain-page.ts";

export { browserAccess } from "./browser-access.ts";
export { builtPages, pagesFromSource } from "./pages.ts";
export { webData } from "./data.ts";

type Request = HttpServerRequest.HttpServerRequest;

interface Options {
  /** Whether a request was sent to this server under a name. */
  sentTo: (name: string, request: Request) => boolean;
  /** Whether no other site is known to have sent the request. */
  fromOwnPages: (name: string, request: Request) => boolean;
  browsers: BrowserAccess;
  pages: Pages;
  data: WebData;
  /** What to run to be let in. */
  openCommand: string;
}

const refused = Response.text("Invalid local request.", { status: 403 });
const cookieName = "friction";

/** Serves the pages under their own name, and leaves every other request to the other routes. */
export function webRoutes({ sentTo, fromOwnPages, openCommand, ...options }: Options) {
  const { browsers, pages, data } = options;
  const run = `<p>Run this in the Friction checkout, with the server’s port and data directory if you changed them. Friction asks again after it restarts.</p><p><code>${openCommand}</code></p>`;
  const closed = plainPage({ title: "Open Friction from your terminal", status: 401, body: run });

  const letIn = (ticket: string | null) => {
    const cookie = browsers.redeem(ticket ?? "");
    if (cookie === undefined)
      return plainPage({ title: "This link no longer works", status: 403, body: run });

    return Response.setCookieUnsafe(
      plainPage({ title: "Opening Friction", body: "", goesOn: true }),
      cookieName,
      cookie,
      { httpOnly: true, sameSite: "strict", path: "/", maxAge: "30 days" },
    );
  };

  const answer = (request: Request) => {
    if (!fromOwnPages(browsers.name, request)) return Effect.succeed(refused);
    const [path, query] = request.url.split("?");
    if (path === "/open" && request.method === "GET")
      return Effect.sync(() => letIn(new URLSearchParams(query).get("ticket")));
    if (!browsers.allows(request.cookies[cookieName])) return Effect.succeed(closed);
    return pages(request, data);
  };

  return Layer.merge(
    HttpRouter.add("GET", "/", Effect.succeed(closed)),
    HttpRouter.middleware(
      (others) =>
        Effect.flatMap(HttpServerRequest.HttpServerRequest, (request) =>
          sentTo(browsers.name, request) ? answer(request) : others,
        ),
      { global: true },
    ),
  );
}
