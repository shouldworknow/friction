import type { CliSettings } from "./commands.ts";
import { sendImport } from "./import/client.ts";

export { identifyProject } from "./workspaces/project.ts";
export { requestSources } from "./sources/client.ts";
export { Saved, Summary } from "./import/contract.ts";
export { codex } from "./access/agents.ts";
export { installSkill } from "./access/install-skill.ts";

// Takes any body, so tests can send requests the server should refuse.
export function requestImport(settings: CliSettings, body: object) {
  return sendImport(settings, body, { timeoutMs: 120_000 });
}
