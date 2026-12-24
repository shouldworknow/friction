# Friction

Software can pass every test and still get in your way.

Friction aims to help developers understand and improve how humans and AI agents experience software.

The [first prototype](docs/prototype.md) explores how AI agents experience MCP servers.

See also [Product vision](docs/product.md), [Engineering principles](docs/engineering.md) and [Apache 2.0](LICENSE).

## Development

Run `./setup` from the repository root. If it installs Vite+ locally, run `source .vite-plus/env` in each new shell. Check the workspace with `vp run verify`.

See the [development guide](docs/development.md) for prerequisites, Git hooks and focused checks.

## Try the local app

Start the local server with `vp run friction serve`. In a second terminal in this checkout, run `vp run friction init` and then `vp run friction workspace current`. See [the Workspace guide](docs/development.md#create-and-select-a-local-workspace) to link another project or use a separate development database.

[Import a Codex session](docs/development.md#import-a-codex-session) to review masked Records, save them in the selected Workspace and inspect the resulting Source.

Run `vp run friction setup codex` for [Codex configuration and Workspace access](docs/development.md#connect-codex-to-a-workspace). With a grant, Codex can [find Sources and inspect cited Records](docs/development.md#inspect-saved-evidence-through-mcp) using `list_sources` and `read_records`. The optional [Investigation skill](docs/development.md#install-the-investigation-skill) guides Codex through comparing attempts and citing Findings.

[Evaluate an Investigation](evals/investigation/README.md) to compare answers from inline transcripts, searchable files and Friction MCP with or without the skill.

## Try Harbor

After setup, run `vp run analyze` offline to explore five saved Runs of the [Harbor example](examples/harbor/README.md). Run `vp run compare` to see what changed when Harbor exposed remaining estimates. Each command prints a file URL. Open it and expand Evidence under a Claim to inspect its sources.

To collect fresh Records and generate Findings, follow the [live Investigation instructions](examples/harbor/README.md#run-a-live-investigation). This uses paid model calls.
