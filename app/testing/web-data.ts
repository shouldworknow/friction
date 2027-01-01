import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempDisposableSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { asDeveloper } from "@friction/access/testing";
import { openSessionImports } from "@friction/ingestion";
import { webData } from "@friction/web";
import { Effect, Exit, Scope } from "effect";
import { assert, vi } from "vite-plus/test";
import { agents, keepSession, type Agent, type Session } from "./agent-sessions.ts";
import { investigated } from "./analyses.ts";
import { openDatabase } from "./sources.ts";

/** What the server gives to the pages, with a home for each agent that `openHomes` puts in place. */
export async function openWebData() {
  await using setup = new AsyncDisposableStack();
  const database = setup.use(await openDatabase());
  const homes = setup.use(mkdtempDisposableSync(join(tmpdir(), "friction-homes-")));
  const scope = Scope.makeUnsafe();
  setup.defer(() => Effect.runPromise(Scope.close(scope, Exit.void)));

  const hidden = homes.path;
  const imports = await database.run(
    Effect.provideService(openSessionImports(), Scope.Scope, scope),
  );
  const data = await database.run(webData({ asDeveloper, imports, hidden: [hidden] }));
  /** What the pages get while something is broken. */
  const failingWith = (failure: Error) =>
    database.run(webData({ asDeveloper: () => Effect.die(failure), imports, hidden: [hidden] }));
  const opened = setup.move();

  function openHomes() {
    const root = join(homes.path, randomUUID());
    const home = (agent: Agent) => join(root, agent);
    for (const agent of ["claude", "codex"] as const) {
      mkdirSync(home(agent), { recursive: true });
      vi.stubEnv(agents[agent].variable, home(agent));
    }
    return {
      root,
      keep: (agent: Agent, session: Omit<Session, "directory"> & { directory?: string }) =>
        keepSession(home(agent), agent, { directory: "/work/harbor", ...session }),
    };
  }

  return {
    data,
    /** What the server keeps from an analyst. */
    hidden,
    investigated: (workspace: string, investigation: Parameters<typeof investigated>[1]) =>
      database.run(investigated(workspace, investigation)),
    failingWith,
    openHomes,
    run: database.run,
    createWorkspace: database.createWorkspace,
    [Symbol.asyncDispose]: () => opened.disposeAsync(),
  };
}

type Data = Awaited<ReturnType<typeof openWebData>>["data"];

/** An Investigation that the pages got, for a test that expects one. */
export function investigationIn(answer: Awaited<ReturnType<Data["investigation"]>>) {
  assert(answer && "sources" in answer);
  return answer;
}
