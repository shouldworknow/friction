import { homeVariable } from "@friction/agent-home";
import type { SourceType } from "@friction/sources/core";
import { Effect } from "effect";
import { HomeUnresolved } from "./problems.ts";

/** An agent's home, or which variable to check when it can't be found. */
export const resolved = <Home>(agent: SourceType, home: (agent: SourceType) => Home) =>
  Effect.try({
    try: () => home(agent),
    catch: () => new HomeUnresolved({ variable: homeVariable(agent) }),
  });
