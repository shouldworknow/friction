import type { CliSettings } from "./commands.ts";
import { developerRequest } from "./developer-client.ts";
import { explainImport, scanTimeoutMs } from "./import/client.ts";
import { importContract } from "./import/contract.ts";

export { identifyProject } from "./workspaces/project.ts";
export { requestSources } from "./sources/client.ts";
export { Saved, Summary } from "./import/contract.ts";
export { codex } from "./setup/agents.ts";
export { installSkill } from "./setup/install-skill.ts";

// Takes any body, so tests can send requests the server should refuse.
export function requestImport(settings: CliSettings, body: object) {
  return developerRequest(settings, importContract, body, explainImport(settings), {
    timeoutMs: scanTimeoutMs,
  });
}
