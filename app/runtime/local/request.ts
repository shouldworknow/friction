import { IncomingMessage } from "node:http";
import type { HttpServerRequest } from "effect/http";

export function localRequest({ headers, source }: HttpServerRequest.HttpServerRequest) {
  return (
    source instanceof IncomingMessage &&
    headers["host"] === `127.0.0.1:${source.socket.localPort}` &&
    headers["origin"] === undefined
  );
}
