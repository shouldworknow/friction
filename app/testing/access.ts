import { randomUUID } from "node:crypto";
import { mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Schema } from "effect";
import { developerAuthorization } from "../runtime/local/credentials.ts";
import { connect, probeRuntime } from "./mcp.ts";

const text = Schema.decodeUnknownSync(Schema.NonEmptyString);

export async function openProbe(root?: string) {
  await using setup = new AsyncDisposableStack();
  const directory =
    root ?? setup.use(mkdtempDisposableSync(join(tmpdir(), "friction-access-"))).path;
  const server = setup.use(await probeRuntime(directory));
  const opened = setup.move();

  function inWorkspace(name: string) {
    const access = (action: string) => server.run("access", action, "codex", "--workspace", name);
    const headers = () => server.headers("--workspace", name);

    return {
      grant: () => access("grant"),
      revoke: () => access("revoke"),
      status: () => access("status"),
      headers,
      credentialFile: async () => {
        const { Authorization } = await headers();
        const [, grantId] = /^Bearer ([^.]+)\./.exec(text(Authorization)) ?? [];
        return join(directory, `grant-${text(grantId)}.token`);
      },
    };
  }

  async function createWorkspace() {
    const name = randomUUID();
    const [, id] = (await server.run("workspace", "create", name)).split("\t");
    return { name, id: text(id), ...inWorkspace(name) };
  }

  async function createGrantedWorkspace() {
    const workspace = await createWorkspace();
    await workspace.grant();
    return { ...workspace, credentials: await workspace.headers() };
  }

  async function openSession(headers: Record<string, string>) {
    const { client, transport, ...session } = await connect(server.url, headers);
    // Once it has listed the tools, the client checks every result against the tool's output schema.
    await client.listTools();
    const read = (args = {}) => client.callTool({ name: "probe", arguments: args });
    return { ...session, id: text(transport.sessionId), read };
  }

  return {
    url: server.url,
    developerHeaders: () => ({
      Authorization: developerAuthorization(
        join(directory, "postgres"),
        Number(server.url.port),
        false,
      ),
    }),
    inWorkspace,
    createWorkspace,
    createGrantedWorkspace,
    openSession,
    [Symbol.asyncDispose]: () => opened.disposeAsync(),
  };
}
