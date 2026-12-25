import { Effect } from "effect";
import { developerAuthorization } from "../runtime/local/credentials.ts";

export function developerHeader(...server: Parameters<typeof developerAuthorization>) {
  const authorization = Effect.runSync(developerAuthorization(...server));
  if (authorization === undefined) throw new Error("No server has published this port.");
  return authorization;
}
