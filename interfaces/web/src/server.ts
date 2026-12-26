import handler, { createServerEntry } from "@tanstack/react-start/server-entry";
import type { WebData } from "../contract.ts";

/** What the server hands each request for a page. */
export interface PageContext {
  data: WebData;
}

declare module "@tanstack/react-start" {
  interface Register {
    server: { requestContext: PageContext };
  }
}

export default createServerEntry({
  fetch: (request, options) => handler.fetch(request, options),
});
