# Friction

Software can pass every test and still get in your way.

Friction aims to help developers understand and improve how humans and AI agents experience software.

The [first prototype](docs/prototype.md) will explore how AI agents experience MCP servers.

[Product vision](docs/product.md) · [Engineering principles](docs/engineering.md) · [Apache 2.0](LICENSE)

## Development

Run `./setup` from the repository root. If it installs Vite+ locally, run `source .vite-plus/env` in each new shell. Check the workspace with `vp run verify`.

See the [development guide](docs/development.md) for prerequisites, Git hooks and focused checks.

## Try Harbor offline

After setup, run `vp run analyze` to explore five saved Runs of the [Harbor example](examples/harbor/README.md). Run `vp run compare` to see what changed when Harbor exposed remaining estimates. Each command prints a file URL. Open it and expand Evidence under a Claim to inspect its sources.
