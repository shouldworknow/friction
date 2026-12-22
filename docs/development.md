# Development guide

## Set up a checkout

Run `./setup` from the root of each checkout. The first run needs network access. If setup installs Vite+ locally, run `source .vite-plus/env` in each new shell. Setup leaves your shell profiles unchanged.

The installer supports macOS and glibc-based Linux on ARM64 and x64. It needs Bash, curl, tar and either shasum or GNU coreutils. On minimal Debian or Ubuntu images, install `ca-certificates`, `curl` and `libatomic1`.

## Check your changes

While editing, use `vp check` for static checks, `vp fmt <path>` to format a file and `vp test` to run tests without coverage.

Before requesting review, run `vp run verify`. It checks formatting, lint and types, then runs tests with [coverage](../vite.config.ts). It leaves source files unchanged. [CI](../.github/workflows/verify.yml) runs the same command.

## Commit and open a pull request

The [pre-commit hook](../.vite-hooks/pre-commit) formats staged files. If lint fails, fix the violations and stage the changes again.

Follow the [commit and PR title conventions](development-workflow.md#managing-changes). Scopes are optional. Preserve the capitalization of names like GitHub. Test a title against the [commitlint rules](../commitlint.config.ts) locally.

```sh
printf '%s\n' 'docs: simplify the development guide' | vp exec commitlint
```

## Manage Git hooks

Setup installs [Vite+ hooks](../.vite-hooks/) unless Git already uses other hooks. Use `VP_GIT_HOOKS=0 ./setup` to skip installation for that run.

- `vp hooks status` shows which hooks are active.
- `vp hooks disable` disables hooks for the whole clone, including linked worktrees.
- `vp hooks enable` installs or repairs the hooks.

## Change the tooling

- Test setup and hooks with `./tools/test-setup.sh`. It needs network access and uses a clean checkout of the last commit, so commit your changes first.
- Test commit and PR title rules with `vp test run tools/commit-message.test.ts`.
- When updating Vite+, match `@vitest/coverage-v8` and `@vitest/browser-playwright` in the [dependency catalog](../pnpm-workspace.yaml) to the Vitest version shown by `vp --version`.

See also [Development environment](development-environment.md) and [Development workflow](development-workflow.md).
