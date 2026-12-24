# Temporal for durable Investigations

**Not built.** Today only the [Harbor example](../../examples/harbor/README.md) runs agents, in a single process.

## Agreed design

**Durability**

- Run Investigations in the background with Temporal, locally and when hosted. Friction's own state stays in PostgreSQL.
- Model each Investigation as a Workflow and each Run as a child Workflow. Execute the agent loop as one Activity without automatic retries.
- Run workers in a separate process. Use a transactional outbox to create Workflows together with PostgreSQL changes.
- Start Temporal and its workers on demand. Reading existing Findings should need neither.

**Interrupted Runs**

- Save Records as a Run progresses. A failure in the System under investigation is part of the Experience.
- When infrastructure fails, keep the Run's Records and continue with a new Run. The first may have changed the System, so replace it automatically only when that is safe. Otherwise ask.

**Environments and permissions**

- Provision, configure and clean up environments independently of the agent loop. Limit concurrency per environment, because one Run can change what another encounters.
- Let Scenarios and environment definitions live with application code or in Friction. Snapshot them when an Investigation starts.
- Require a permission policy for each environment. A Scenario can narrow it. Repository configuration can restrict access but never grant it.
- Check permissions and credentials before each Action, so changes apply during a Run. Keep restricted Actions visible to the agent.

**Web applications**

- Use Playwright with semantic interaction first, and save screenshots as Records.

## Why

- A Workflow waiting for approval survived restarts of its worker, the server and PostgreSQL.
- A unique key prevented a duplicate write after a worker was lost. With retries off, a Run with an unknown Outcome stayed interrupted and could be recovered. This trial used simulated Runs.
- A fresh local cluster took a median 2.64 seconds to finish its first Workflow. The server and worker used about 348 MiB when idle, which is why they start on demand.

## Watch for

An Effect supervisor replaced a separate process manager, but one change stopped PostgreSQL while Temporal still used it and every cleanup check passed. Test the order directly: drain workers, stop Temporal, then stop PostgreSQL. Forced termination leaves child processes running, so verify ownership before cleaning them up.
