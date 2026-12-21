# Friction

Software can pass every test and still get in your way.

Friction aims to help developers understand and improve how humans and AI agents experience software.

The [first prototype](docs/prototype.md) will explore how AI agents experience MCP servers.

[Product vision](docs/product.md) · [Engineering principles](docs/engineering.md) · [Apache 2.0](LICENSE)

## Development

Run `./setup` from the repository root. If it installs Vite+ locally, run `source .vite-plus/env` in each new shell. Check the workspace with `vp run verify`.

See the [development guide](docs/development.md) for prerequisites, Git hooks and focused checks.

## Try the Harbor analysis

After setup, run `vp run analyze` and open the printed file URL. The [offline example](tools/harbor-analysis/README.md) shows Findings from five saved Harbor Runs. Expand Evidence under a Claim to inspect the cited Records.
