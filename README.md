# Friction

Software can pass every test and still get in your way.

Friction aims to help developers understand and improve how humans and AI agents experience software.

The [first prototype](docs/prototype.md) will explore how AI agents experience MCP servers.

[Product vision](docs/product.md) · [Engineering principles](docs/engineering.md) · [Apache 2.0](LICENSE)

## Development

From the repository root, run `./setup`. Setup reuses Vite+ when it manages both Node.js and pnpm. It installs the workspace from the frozen lockfile and verifies both runtime and package manager versions.

If setup installs Vite+ in `.vite-plus/`, activate it in each new shell before using `vp`. Setup leaves your shell profiles unchanged.

```sh
source .vite-plus/env
```

Use `vp exec tsc` to type-check the tooling. Run `./tools/test-setup.sh` to test the committed revision in a clean checkout, including a repeat install from the local cache.

The first setup needs network access. The local installer supports macOS and glibc-based Linux on ARM64 and x64. It uses Bash, curl, tar and either shasum or GNU coreutils. On minimal Debian or Ubuntu images, install `ca-certificates`, `curl` and `libatomic1`.
