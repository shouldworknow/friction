# Technical findings

These findings explain choices in the [technology stack](technology-stack.md), [architecture](architecture.md) and [development workflow](development-workflow.md). The trials used small, mostly synthetic workloads on Apple silicon. Timings describe those workloads. Individual coding agent submissions showed what was feasible and where mistakes slipped through. They tell us little about average productivity.

## Run execution

Both conventional TypeScript with Zod and Effect passed the same 57 Run checks. Their timings were nearly identical once each Run included three PostgreSQL transactions. Effect’s advantage appeared when a helper gained a new failure. The compiler flagged the unhandled case at the Activity boundary. Both implementations accepted arbitrary throws. Classify rejected promises at integration boundaries so expected failures stay visible to callers.

A timeout can leave the System changed. Both implementations requested cancellation, waited for the tool to settle and discarded late Feedback. A tool that never settles can hold cleanup open indefinitely. Test that case separately from cooperative cancellation.

## Models and MCP

Effect AI and Vercel AI SDK passed all 25 simulated OpenAI and Anthropic cases. Vercel needed less adapter code. Effect gave consistent typed failures across providers. Live checks covered successful Anthropic calls only. Validate proposed Actions before execution and test truncated streams, token limits and unexpected retries.

Adapters sent different schema strictness and caching settings for the same tool. Preserve the link between the actual request, the response, any transformations and what the Actor saw. Redact sensitive data before persistence.

The official MCP TypeScript client preserved tool changes and cancellation behavior over stdio and Streamable HTTP. In a separate check, the SDK reported the same error code for invalid server output that another tool returned for invalid arguments. Capture the response before SDK validation, retain validation and link both records by session and request. Closing a connection alone did not always stop server work.

For Friction’s server, Effect MCP reused application schemas and handled a contract change without adapter edits. Stateful HTTP sessions allowed cancellation to reach the running operation. Cancelling an Evidence read left the Investigation running.

The initial Effect 4.2.1 adapter rejected session deletion and allowed a change of identity within a session. Enabling `allowSessionTermination` and binding each session to its authenticated owner resolved both issues. Retest these behaviors and permission changes on upgrades. The server API was unstable in that version. Both MCP trials used controlled fixtures.

## Observation storage

PostgreSQL served indexed Run timelines fastest. DuckDB attached to PostgreSQL delegated all three queries back to it by default. At one million narrow Observations, retry analysis took 197 ms in PostgreSQL and 23 ms on Parquet, but exporting the snapshot took 175 ms. Repeated analysis justified the export in this workload. Show the snapshot’s scope and freshness. Recheck with realistic payloads and concurrent writes before investing in a separate analytics pipeline.

## Queries and migrations

Kysely caught references to missing tables and combined dynamic filters correctly. In the Drizzle probe, the second dynamic filter replaced the first. With current generated types, Kysely caught five of six injected mistakes that raw Effect SQL accepted. Both missed an incorrectly typed aggregate. Cast or decode results and verify generated types against the migrated database.

Keep the Kysely bridge private. Test bound parameters against PostgreSQL and account for bypassing Kysely’s result processing. Effect SQL released a connection during cancellation of a blocked write. A conventional adapter needed explicit statement cancellation. Large inserts exceeded the parameter limit at 10,000 rows with seven parameters each. Batching or a native JSONB insert worked within one transaction.

Drizzle Kit caught diverging schema snapshots and kept one migration history. Version 0.31.11 exited successfully without writing a migration when a rename needed interactive input. Check generated output and compare the replayed schema with the declaration.

Drizzle Kit, pgschema and pg-delta all omitted a necessary backfill. Test fresh installs and upgrades with existing data. A direct rename broke older workers. Stage changes when versions overlap. Squawk missed a loss of Workspace isolation, so exercise row-level security with the application role, missing Workspace context and overlapping IDs across Workspaces.

## Local execution and recovery

A local Temporal Workflow waiting for approval survived a worker, server and PostgreSQL restart. A unique key prevented a duplicate database write after worker loss. For a Run with an unknown external Outcome, disabling retries preserved the interruption for recovery. The recovery trial used simulated Runs in Activities.

With installed binaries, a fresh cluster took a median 2.64 seconds to complete its first Workflow. The server and worker together reported about 348 MiB of idle resident memory. Start them on demand so existing Findings remain available without that cost.

An Effect supervisor avoided a separate process manager. Process Compose handled dependency order automatically. A change to the Effect supervisor passed every cleanup check yet stopped PostgreSQL while Temporal was still using it. Verify the order directly. Drain workers, stop Temporal and keep PostgreSQL available until its clients exit. Forced termination left children running with both supervisors. Verify ownership before cleaning up surviving processes.

## Web application

With 50,000 cached Observations, filtering the timeline and updating counts took a median 1.1 ms with TanStack Query and 5.7 ms with an indexed TanStack DB collection in Redact. React gave the same ordering. The test excluded network and rendering to screen. Revisit collections for joins across views or coordinated optimistic edits.

Shared component APIs kept feature code free of CSS with both Panda CSS and CSS Modules. Panda also rejected a spacing token used as a color, though raw CSS variables escaped its checks. Keep those references in the theme. Both Redact and React passed the tested SSR, keyboard and hot reload flows with Base UI in Chrome. Computed style checks caught cascade issues that builds missed. Other browsers and screen readers remain unverified.

## Evaluations and observability

Vitest blocked an unsupported citation while allowing an inconclusive preference. Keep evaluator failures distinct from either result. PostHog’s SDK batched six trials and preserved failure reasons. PostHog and Langfuse used local receivers. Only Phoenix had a live local readback. Save results independently and verify hosted delivery, retry behavior and scorer versions before relying on publication.

All 384 synthetic Investigations completed successfully, yet 44 showed regressions. Agents using Aspire and OpenObserve each identified all 44. Record business outcomes and follow trace context across Temporal and Effect. Error logs alone missed policy denials and recovered failures.

Compare similar workloads. Mean planning time rose from 17.64 to 32.07 ms as the share of large inputs tripled. Applying the original input mix to the new release gave 17.58 ms.

Aspire started faster for individual traces. OpenObserve could aggregate recurring questions in SQL, reducing four targeted responses from about 1.3 MB to 4.4 KB combined. Both agents fetched broad data during open-ended diagnosis. A refused telemetry connection left Investigation outcomes unchanged. Slow receivers remain untested.

## GitHub authorization

An agent with access to a reviewer’s credentials could [approve pending deployments](https://docs.github.com/en/rest/actions/workflow-runs#review-pending-deployments-for-a-workflow-run) without human involvement. Keep approval credentials outside the agent’s reach. In a linear stack, [deploying a pull request can also satisfy the deployment requirement for those below it](https://docs.github.com/en/pull-requests/reference/stacked-pull-requests#branch-protections-and-required-checks).

In a local Git simulation, the final tree hid a changed lower PR that a later PR corrected. Stable patch IDs ignored a visible whitespace change. Comparing paths, modes and full before-and-after Git object IDs per PR caught both revisions and preserved approval across an unrelated rebase.

The simulation bound each decision to the selected PR and its ordered dependencies. A changed dependency invalidated approvals above it. A partial landing required renewed approval without a trusted record of the merged dependency. Verification had to succeed on the exact queue commit. Skipped and neutral results failed that test.

GitHub access was read-only. Before autonomous integration, test submission and approval isolation on each agent platform, changes to the safeguards themselves and real merge groups. Whether a protected environment suffices or an independent GitHub App is needed remains open.
