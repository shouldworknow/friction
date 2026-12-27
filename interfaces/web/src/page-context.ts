import type { PageContext } from "./server.ts";

/** What the server handed this request. It checks permissions behind every function in it. */
export function from(context: PageContext | undefined) {
  if (!context) throw new Error("The server passed no data with this request.");
  return context.data;
}
