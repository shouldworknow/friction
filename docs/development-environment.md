# Development environment

These decisions describe how we intend to shape Friction’s development environment so developers and coding agents can make and verify changes quickly, confidently and consistently. See the [development guide](development.md) and workspace configuration for what is active today.

## Setup and toolchain

Provide one repeatable setup command for local development, cloud agents and CI. A fresh checkout should require no manual configuration.

Reuse a compatible Vite+ installation or bootstrap an isolated copy. Use Vite+ to provision pinned versions of Node.js and pnpm without changing the user’s global setup.

Prefer official packages and installers for additional tools. For standalone downloads, share version pins, integrity checks and caching with Friction’s [local distribution](technology-stack.md#distribution-and-deployment) where practical.

Fetch browsers and service binaries on demand locally. Provide a setup option that prepares everything needed for offline deterministic verification. Use it by default in cloud environments.

Prefer native tool commands for everyday work. Add project commands when several tools need to work together.

Use GitHub Actions to coordinate work. Prefer one command per step and keep implementation logic in locally testable project commands.

## Configuration and credentials

Derive defaults automatically. Use configuration files for persistent preferences and environment variables for overrides. Deterministic verification should require no credentials.

Keep credentials separate from configuration and application code. Use fnox with a local secret store and prefer platform-managed credentials in the cloud.

Allow agents to operate autonomously within explicit permissions and budgets. Require approval for elevated access, consequential operations and budget increases. Deny access to production data by default.

Prefer a proxy that attaches credentials only to permitted requests. Verify with synthetic credentials that agents cannot retrieve secrets or change their own permissions. Hand off operations when these guarantees cannot be enforced.

## Worktree isolation

Developers and coding agents should be able to work on Friction concurrently without interfering with each other.

Run [setup](development.md#set-up-a-checkout) in each checkout, independently of the tool that created it. Start services only when needed.

Share a PostgreSQL cluster and Temporal Server across compatible worktrees. Give each worktree separate development and test databases and its own Temporal namespace. Keep development and test workloads isolated.

Isolate processes and artifacts by worktree. Clean up only resources the worktree owns, with the option to retain them for debugging.

For development and demos, seed a project in the regular Friction application with version-controlled synthetic data from an example. Developers should be able to explore saved Investigations without running agents or making model calls. Each test controls its own data.

## Workspace organization

Organize the monorepo around [domain capabilities](architecture.md#share-one-application-core). Each capability owns its domain rules, application logic, persistence, web features and MCP operations. Applications bring capabilities together and own routing, navigation and layout.

Start with one package per capability in `capabilities/`. Split it when dependencies, runtime constraints or build performance justify separate packages.

Put shared technical code in dedicated foundation packages and repository tooling in `tools/`.

Organize `examples/` by System. Keep the example implementation, Scenarios, saved Records and sample results together. [Harbor](../examples/harbor/README.md) shows how an example can exercise a capability through its public interface.

Organize `evals/` by what we assess, such as [Analysis](../evals/analysis/README.md) or [Comparison](../evals/comparison/README.md). Keep criteria, reference judgments and regression cases here. Tests of implementation behavior stay alongside the code.

Evaluations can use examples. Capabilities depend on neither. Keep evaluation criteria and reviewer judgments out of the inputs to the agents being evaluated.

By default, one capability owns each domain concept. Introduce a shared kernel only when multiple capabilities must agree on its meaning and rules.

## Module boundaries

Allow capabilities to depend on each other through public exports. Introduce dependency inversion when it helps them evolve independently. Keep dependencies acyclic and apply the same rules to types and values.

Keep domain behavior in each capability’s `core/` pure. Use Effect Schema, branded types and typed results where useful. Keep orchestration, services and I/O outside the domain model.

Share types across runtimes through explicit contracts. Expose browser-safe domain rules when immediate feedback helps the user. The server remains authoritative.

Define allowed dependencies by module category, including within a package. Use JS Boundaries with Oxlint for import rules, Fallow for cycles and TanStack Start for browser and server import protection. Add custom checks only for gaps in enforcement.

## Dependencies and generated files

Pin exact dependency versions centrally in pnpm catalogs. Commit the lockfile and enforce frozen installs. Require explicit agreement for new production dependencies, frameworks, infrastructure and privileged installation scripts.

Restrict dependency sources, enforce a minimum release age and reject downgrades in publishing trust. Require separate approval for build scripts and bundled agent skills.

Check vulnerabilities, registry signatures and licenses. Use GitHub Dependency Review for pull requests, with Socket as an advisory check initially.

Commit Drizzle migrations, schema snapshots and generated Kysely types. Review generated SQL and [verify migrations against fresh and populated databases](technical-findings.md#queries-and-migrations). Check that the declared schema, migrated database and generated types agree.

Regenerate the route tree and Panda CSS utilities automatically when their inputs change. Keep these files and build outputs out of version control.

## Quality safeguards

Start with strict safeguards. Automate enforcement wherever practical and review whether the rules encourage good design.

Use strict TypeScript and type-aware linting. Check domain identifiers, exhaustive handling of states, expected failures and validation at system boundaries. Enforce dependency hygiene and strict limits on complexity, nesting, size and duplication.

Hold tests to equally high standards. Allow repetition that keeps tests self-contained. Check for shared mutable state, conditional test logic, disabled tests, excessive mocking and weak assertions.

Require complete line and branch coverage of changed deterministic business rules. Set high thresholds elsewhere, aiming for complete coverage.

Use Fallow for selective mutation testing and supplement it with targeted mutations of domain rules. Inspect surviving mutations to understand which regressions our tests might miss.

Test safeguards with examples that should pass and others that should fail. Keep exceptions narrow, explain why they are necessary and require explicit human acknowledgment. Follow the [separate approval process](development-workflow.md#repository-maintenance) for weakening safeguards.

## Verification experience

Keep [verification](development-workflow.md#verification) fast during development. Apply safe mechanical fixes only to files being changed. CI reports problems without modifying tracked files.

Summarize failures, warnings and skipped checks while preserving native diagnostics. For project rules, include a stable identifier, explain what went wrong and why it matters, suggest a correction and provide the smallest command that verifies the fix. Link to more detail when useful.

Measure setup time, incremental and full verification times, and resource usage across clean checkouts and concurrent worktrees.

Evaluate the development environment with independent coding agents performing realistic tasks. Check whether they can discover commands, understand failures, correct mistakes and verify their work without weakening safeguards.
