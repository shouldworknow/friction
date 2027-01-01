# 21. Keep Findings when their Sources are removed

**Status:** Accepted, 2026-12-26

## Context

Friction saves each Investigation with its Findings, which quote and paraphrase masked Records. A developer can remove a Source at any time, and a Finding often cites several. We could delete a Finding with its Source, block the removal, or keep the Finding without its Evidence. We could also save nothing until [Temporal](0006-temporal.md) runs Investigations.

## Decision

Keep an Investigation and its Findings until a developer deletes it. A Finding keeps the refs of Records that are gone, so an interface can say what can't be checked any more.

Run the analyst inside Friction's server for now. Save the Investigation when it starts, and save how it ended. If the server stops first, the Analysis is lost and the Investigation counts as interrupted. An Investigation started in the browser goes on after its page is closed. Each Workspace runs one at a time.

## Consequences

- Friction masks Records, but not the question or the Findings. The analyst sees only masked Records of the Sources, though it can read [other files on the machine](0018-coding-agent-analysts.md).
- Anyone who can use the web application can start a coding agent under the account signed in where Friction runs. That suits a server for one developer. A hosted Friction needs [its own permission](0023-permissions-in-operations.md) for it.
- Removing a Source doesn't remove what Findings say about it. `sources remove` names those Findings and offers to delete their Investigations. Afterwards, a Finding says which part can't be checked.
- Importing a removed session again creates a new Source, so old refs never lead to it.
- Only the server that runs an analyst knows that it's under way. That holds while [one server uses a database](../engineering/codebase.md#workspace-data-and-access).
- Temporal can later replace how an Investigation runs without changing what is saved.
