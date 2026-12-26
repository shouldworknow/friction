import { IncomingMessage } from "node:http";
import type { HttpServerRequest } from "effect/http";

type Request = HttpServerRequest.HttpServerRequest;

/** The host a request names when it's sent to this server under a name. */
function hostFor(name: string, { source }: Request) {
  return source instanceof IncomingMessage ? `${name}:${source.socket.localPort}` : undefined;
}

export function sentTo(name: string, request: Request) {
  const host = hostFor(name, request);
  return host !== undefined && request.headers["host"] === host;
}

/** Accepts the CLI and coding agents. A request with an origin comes from a web page. */
export function localRequest(request: Request) {
  return sentTo("127.0.0.1", request) && request.headers["origin"] === undefined;
}

/**
 * Whether no other site is known to have sent a browser's request. Browsers always name the origin
 * of a request that could change something, but another page can cause a GET without one.
 */
export function fromOwnPages(name: string, request: Request) {
  const { origin } = request.headers;
  if (origin !== undefined) return origin === `http://${hostFor(name, request)}`;
  return request.method === "GET" || request.method === "HEAD";
}
