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

The first setup needs network access. The local installer supports macOS and glibc-based Linux on ARM64 and x64. It uses Bash, curl, tar and either shasum or GNU coreutils. On minimal Debian or Ubuntu images, install `ca-certificates`, `curl` and `libatomic1`.

## Verification

Run `vp run verify` before opening a PR. It checks formatting, lint and types, then runs the tests with coverage. It leaves source files unchanged.

- `vp check` runs the static checks. Use `vp fmt <path>` to format a file.
- `vp test` runs the tests without coverage. Pass a test file to narrow the run.
- `./tools/test-setup.sh` tests the committed revision from a clean checkout. It needs network access.

The [`verify` job](.github/workflows/verify.yml) runs the same command on pull requests, merge groups and pushes to `main`. Pull requests also run GitHub Dependency Review.

Tooling requires at least 90% coverage of lines, branches, functions and statements. Keep `@vitest/coverage-v8` aligned with the Vitest version shown by `vp --version`.
