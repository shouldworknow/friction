// Runs in the reference browser's container. Playwright's server checks each
// connection's host and origin only while it listens on the loopback, and even
// then lets in any page on localhost, so it listens there, and this forwards
// the port the container publishes to it, for requests to a secret path alone.
import { spawn } from "node:child_process";
import { connect, createServer, type Socket } from "node:net";

const published = 3000;
const internal = 3001;
const refused = "HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";

/**
 * The request line to pass on for one such as "GET /<secret>?query HTTP/1.1",
 * which Playwright's server gets as "GET /?query HTTP/1.1", or none for a
 * request to any other path.
 */
export function forwardedLine(line: string, secret: string): string | undefined {
  const [method, target = "", version] = line.split(" ");
  const [path, query = ""] = target.split(/(?=\?)/u);
  return path === `/${secret}` ? `${method} /${query} ${version}` : undefined;
}

function forward(client: Socket, secret: string): void {
  client.on("error", () => client.destroy());
  let head = Buffer.alloc(0);
  const firstLine = (chunk: Buffer) => {
    head = Buffer.concat([head, chunk]);
    const end = head.indexOf("\r\n");
    if (end === -1) {
      if (head.length > 8192) client.destroy();
      return;
    }
    client.off("data", firstLine);
    const line = forwardedLine(head.subarray(0, end).toString("latin1"), secret);
    if (line === undefined) client.end(refused);
    else pipe(client, line, head.subarray(end));
  };
  client.on("data", firstLine);
}

function pipe(client: Socket, line: string, rest: Buffer): void {
  const upstream = connect(internal, "127.0.0.1");
  upstream.on("error", () => client.destroy());
  client.on("close", () => upstream.destroy());
  upstream.write(line);
  upstream.write(rest);
  client.pipe(upstream).pipe(client);
}

if (import.meta.main) {
  const secret = process.env["FRICTION_REFERENCE_SECRET"];
  if (secret === undefined || secret.length < 32) throw new Error("Set a secret of 32 characters.");
  const server = spawn(
    "node",
    [
      "/reference/node_modules/playwright/cli.js",
      "run-server",
      `--port=${internal}`,
      "--host=127.0.0.1",
    ],
    { stdio: "inherit" },
  );
  server.on("exit", (code) => process.exit(code ?? 1));
  createServer((client) => forward(client, secret)).listen(published, "0.0.0.0");
}
