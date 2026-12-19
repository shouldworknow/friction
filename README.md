# Friction

Software can pass every test and still get in your way.

Friction aims to help developers understand and improve how humans and AI agents experience software.

The [first prototype](docs/prototype.md) will explore how AI agents experience MCP servers.

[Product vision](docs/product.md) · [Engineering principles](docs/engineering.md) · [Apache 2.0](LICENSE)

## Development

Use macOS or glibc-based Linux on ARM64 or x64. The first run needs network access, curl, tar and either sha256sum or shasum. On minimal Debian or Ubuntu images, install `ca-certificates`, `curl` and `libatomic1` for Node.js.

Run setup from the repository root.

```sh
./vp install --frozen-lockfile
```

The launcher reuses a matching Vite+ CLI or verifies and installs a copy in `.vite-plus/`. Vite+ manages the pinned Node.js and pnpm versions. No global installation or shell activation is needed. After an online install, the same user can repeat the command with `--offline` while the local tools and package cache are available.

Verify the toolchain and type-check the workspace tooling with the following commands.

```sh
./vp exec node tools/verify-setup.ts
./vp exec tsc
```

Run `./tools/test-setup.sh` to test the committed revision from a clean checkout with an empty home. When updating Vite+, refresh `tools/vp.sha256` from the matching [release](https://github.com/voidzero-dev/vite-plus/releases).
