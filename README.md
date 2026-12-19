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

## Git hooks

Run `./setup` in each checkout. It installs [Vite+ hooks](.vite-hooks/) unless Git already uses other hooks. Use `VP_GIT_HOOKS=0 ./setup` to skip installation for that run.

- `vp hooks status` shows which hooks are active.
- `vp hooks disable` disables the hooks for this clone, including linked worktrees.
- `vp hooks enable` installs or repairs the hooks.

Before a commit, `vp staged` formats staged files and reports lint violations. Fix violations and stage the changes yourself. The commit message hook checks [Conventional Commits](docs/development-workflow.md#managing-changes).

## Verification

Run `vp run verify` before opening a PR. It checks formatting, lint and types, then runs the tests with coverage. It leaves source files unchanged.

- `vp check` runs the static checks. Use `vp fmt <path>` to format a file.
- `vp test` runs the tests without coverage. Use `vp test run tools/commit-message.test.ts` to check the commit and PR title rules.
- `./tools/test-setup.sh` tests setup and Git hooks from a clean checkout of the committed revision. It needs network access.

The [`verify` job](.github/workflows/verify.yml) runs the same command on pull requests, merge groups and pushes to `main`. Pull requests also run GitHub Dependency Review and check the title, including on drafts and title edits. Test a title locally with `printf '%s\n' 'ci: verify pull requests' | vp exec commitlint`.

Tooling requires at least 90% coverage of lines, branches, functions and statements. Keep `@vitest/coverage-v8` aligned with the Vitest version shown by `vp --version`.
