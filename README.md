# Friction

Software can pass every test and still get in your way.

Friction aims to help developers understand and improve how humans and AI agents experience software.

The [first prototype](docs/prototype.md) explores how AI agents experience MCP servers.

See also [Product vision](docs/product.md), [Engineering principles](docs/engineering.md) and [Apache 2.0](LICENSE).

## Development

Run `./setup` from the repository root. If it installs Vite+ locally, run `source .vite-plus/env` in each new shell. Check the workspace with `vp run verify`.

See the [development guide](docs/development.md) for prerequisites, Git hooks and focused checks.

## Try the local app

After setup, follow these guides in order.

1. [Run Friction and create a Workspace](docs/guides/workspaces.md) for your project.
2. [Import a Codex session](docs/guides/codex-sessions.md) and review what gets saved.
3. [Let Codex investigate your Sources](docs/guides/codex-access.md) and cite the Records behind its answers.

[Evaluate an Investigation](evals/investigation/README.md) to compare answers from inline transcripts, searchable files and Friction MCP with or without the skill.

## Try Harbor

After setup, run `vp run analyze` offline to explore five saved Runs of the [Harbor example](examples/harbor/README.md). Run `vp run compare` to see what changed when Harbor exposed remaining estimates. Each command prints a file URL. Open it and expand Evidence under a Claim to inspect its sources.

To collect fresh Records and generate Findings, follow the [live Investigation instructions](examples/harbor/README.md#run-a-live-investigation). This uses paid model calls.
