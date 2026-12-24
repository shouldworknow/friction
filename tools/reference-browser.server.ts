// Runs in the reference browser's container. Playwright's server checks each
// connection's host and origin only while it listens on the loopback, and even
// then lets in any page on localhost, so it listens there, and this forwards
// the port the container publishes to it, for requests to a secret path alone.
import { spawn } from "node:child_process";
import { connect, createServer } from "node:net";

const published = 3000;
const internal = 3001;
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

const refused = "HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";

createServer((client) => {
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
    // Such as "GET /<secret>?query HTTP/1.1", which Playwright's server gets as "GET /?query".
    const [method, target = "", version] = head.subarray(0, end).toString("latin1").split(" ");
    const [path, query] = target.split(/(?=\?)/u);
    if (path !== `/${secret}`) {
      client.end(refused);
      return;
    }
    const upstream = connect(internal, "127.0.0.1");
    upstream.on("error", () => client.destroy());
    client.on("close", () => upstream.destroy());
    upstream.write(`${method} /${query ?? ""} ${version}`);
    upstream.write(head.subarray(end));
    client.pipe(upstream).pipe(client);
  };
  client.on("data", firstLine);
}).listen(published, "0.0.0.0");
