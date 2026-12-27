import type { AsDeveloper } from "@friction/access";
import { Effect } from "effect";
import type { WebData } from "./contract.ts";
import { importData, type Imports } from "./data/import.ts";
import { investigationData } from "./data/investigations.ts";
import { openRunners } from "./data/operations.ts";
import { sourceData } from "./data/sources.ts";
import { workspaceData } from "./data/workspaces.ts";

interface Options {
  /** Gives each call the developer's authority. The caller lets the browser in first. */
  asDeveloper: AsDeveloper;
  imports: Imports;
  /** Files of the server's own that no analyst may read. */
  hidden: readonly string[];
}

/** What the pages read and change, for a browser that was let in. */
export const webData = Effect.fn(function* ({ asDeveloper, imports, hidden }: Options) {
  const runners = yield* openRunners(asDeveloper);
  const data: WebData = {
    ...workspaceData(runners),
    ...sourceData(runners),
    ...investigationData(runners, hidden),
    ...importData(runners, imports),
  };
  return data;
});
