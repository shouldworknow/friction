# Architecture

These decisions describe how we intend to build Friction. The [glossary](glossary.md) defines the domain language they use.

## Application design

### Share one application core

Build Friction as a modular monolith organized around domain capabilities. Each capability owns its rules and exposes operations that apply them consistently across the web app, MCP server and background workers.

Keep the domain model independent of interface frameworks, protocols, storage and execution infrastructure.

### Separate evidence collection from analysis

An Investigation can draw on Evidence from agent exploration, production usage and other sources. Keep analysis independent of how that Evidence was collected.

Preserve the origin and Context of each Observation. Keep Findings linked to their supporting Evidence so developers can trace an interpretation back to what Friction observed.

### Separate agent execution from interface integrations

Keep the agent loop independent of individual Interfaces. Each integration lets the agent observe the System and perform Actions.

Preserve how each Interface presents available Actions and communicates Feedback. Discovering what to do and understanding what happened are part of the Experience we’re investigating.

## Running Investigations

### Manage environments independently of agent execution

Keep environment provisioning, configuration and cleanup independent of the agent loop. This lets the same agent operate in shared and isolated environments.

Manage concurrency per environment because one Run can change the state another encounters. Include relevant details of the environment in the Context of each Experience.

### Separate configuration from access control

Allow developers and coding agents to maintain Scenarios and environment definitions alongside application code or within Friction. Snapshot Scenario definitions and execution settings when an Investigation starts so they stay consistent across Runs.

Friction manages connections, credentials and permissions. Contributors can restrict access through repository configuration, but changing a file cannot grant additional access.

### Enforce permissions at execution time

Require an explicit permission policy for each environment. The policy can narrow what the System permits, and a Scenario can restrict access further. Check current permissions and credentials before each Action so changes take effect during a Run.

Keep restricted Actions discoverable so we can observe what the agent chooses. When Friction blocks an Action, inform the agent and let it continue. Record permission changes and interventions in the Context so developers can distinguish them from the System’s Feedback.

### Preserve interrupted Runs

Persist Observations as a Run progresses. Treat failures in the System under investigation as part of the Experience.

When an infrastructure failure interrupts a Run, retain its Evidence and continue the Investigation with a new Run. The interrupted Run may already have changed the System, so start a replacement automatically only when it is safe to do so. Otherwise, require confirmation.

## Deployment and infrastructure

### Support local and hosted deployment

Build Friction to run locally and as a hosted application. Both deployments share the same application core and differ in how infrastructure is provisioned and managed.

Prioritize the local developer experience. A developer should be able to start Friction with a single command, without Docker or separately managed dependencies.

Local Friction runs while at least one session is connected. When the last session ends, Friction shuts down the processes it manages. Pending Investigations resume on the next startup, subject to the [recovery rules for interrupted Runs](#preserve-interrupted-runs).

Hosted Investigations run independently of user sessions.

### Separate transactional and analytical storage

Keep transactional and analytical storage logically separate from the beginning. Use separate interfaces for recording and querying Observations so storage can evolve independently for each access pattern.

Start with [PostgreSQL](technical-findings.md#observation-storage) for both. Bundle PostgreSQL locally, support existing instances and use managed PostgreSQL when hosted. Add Parquet snapshots for exploration with DuckDB when repeated analysis of the same data warrants it.

### Use Temporal for durable Investigations

Investigations run in the background and can survive interruptions. Use [Temporal](technical-findings.md#local-execution-and-recovery) to coordinate execution locally and when hosted. Friction retains ownership of application state in PostgreSQL.

Model each Investigation as a Workflow and each Run as a child Workflow. Execute the agent loop as a single Activity without automatic retries.

Start Temporal and its workers on demand locally. Reviewing existing Findings should require neither.

See also [Product vision](product.md), [Strategy](strategy.md), [Experience principles](experience.md) and [Engineering principles](engineering.md).
