# Development guide

## Set up a checkout

Run `./setup` from the root of each checkout. The first run needs network access. If setup installs Vite+ locally, run `source .vite-plus/env` in each new shell. Setup leaves your shell profiles unchanged.

The installer supports macOS and glibc-based Linux on ARM64 and x64. It needs Bash, curl, tar and either shasum or GNU coreutils. On minimal Debian or Ubuntu images, install `ca-certificates`, `curl` and `libatomic1`.

## Run a development instance

Run `vp run dev` to start Friction from this checkout. Use `vp run friction --dev` for its CLI commands. The [user guides](guides/workspaces.md) apply to both instances.

The development instance is separate from the one you use day to day. It listens on port 4784 and keeps its data in `.friction/` in this checkout. Set `FRICTION_DEV_PORT` and `FRICTION_DEV_DATA_DIR` to change them, using the same values for the server and the CLI. To use any available port, start the server with port `0` and give the CLI the port it prints.

To connect Codex, run `vp run friction --dev setup codex`. It prints a `friction_dev` entry that is disabled by default. Start Codex with `codex -c mcp_servers.friction_dev.enabled=true` to enable it for one session.

## Use a local secret across worktrees

Setup, verification and the Harbor examples run without fnox. For experiments that need the Friction Anthropic key, install [fnox](https://fnox.jdx.dev/) and run `fnox check --strict --all` from the checkout root. It checks access without printing the key.

Every checkout containing [fnox.toml](../fnox.toml) uses the same [OS keychain](https://fnox.jdx.dev/providers/keychain) entry for your local account. If the entry already exists, skip setup. To create or rotate it, run `fnox set FRICTION_ANTHROPIC_API_KEY --provider keychain` at the repository root and enter the key at the hidden prompt. Rotation affects all worktrees using that entry.

Use `fnox exec -- <command>` only for a trusted command that needs the key. It receives `FRICTION_ANTHROPIC_API_KEY` in its environment. Keep values out of Git and use `fnox.local.toml` for checkout-specific overrides.

## Check your changes

While editing, use `vp check` for formatting, lint and types, `vp fmt <path>` to format a file, `vp test` to run tests in watch mode and `vp test run` for a single run without coverage.

Run `vp run check:effect` to check for common Effect mistakes such as a missing `yield*`. These diagnostics also run during verification. The pre-commit hook and `vp check` only check the syntax of Effect suppressions.

Before requesting review, run `vp run verify`. It checks formatting, lint, types, [Effect mistakes](../tsconfig.json), dependency cycles and duplication, then runs tests with [coverage](../vite.config.ts) and checks [complexity against that coverage](../.fallowrc.jsonc). It leaves source files unchanged. [CI](../.github/workflows/verify.yml) runs the same command. It also compares the design system's screenshots, which a local run skips unless you start the [reference browser](design-system.md#documentation) with Docker.

### Respond to complexity and duplication failures

Treat a failure as a prompt to look at the design. Splitting a readable function or sharing code that only looks alike can satisfy the check and leave the code worse.

- **CRAP** flags complex functions with little coverage. Test the behavior that matters or simplify the function. Coverage shows that code ran, so check that the tests would catch a mistake. After changing tests, run `vp test run --coverage` before `vp exec fallow health --complexity`.
- **Unmatched coverage** means Fallow could not find a measurement for a function whose estimated score reaches the limit. Check that [Vitest includes the file](../vite.config.ts) and that the report is current. The [named exceptions](../.fallowrc.jsonc) cover lint functions that run in a separate process.
- **Cognitive complexity** flags code that is hard to follow, often because of nesting. Look for a simpler structure before extracting a helper.
- **Duplication** flags copied code outside `*.test.ts` files. Run `vp exec fallow dupes` to see it. Combine the copies when they express the same decision and would change together.
- **Coverage of `core/`** must be complete for lines and branches. Question a branch that no test can reach.

Exceptions need [explicit agreement](development-environment.md#quality-safeguards). Keep them narrow and explain why the code should stay as it is. Verification rejects unexplained suppressions and unused lint and Effect directives. Give the reason in the comment and name the rule for lint and Fallow.

- `// oxlint-disable-next-line <rule> -- <reason>` for lint
- `// @ts-expect-error <reason>` for types
- `// @effect-diagnostics-next-line <rule>:off -- <reason>` for Effect. Use one rule per comment. The tool also reads directives inside strings, so split the directive name when writing examples in test fixtures.
- `// fallow-ignore-next-line complexity -- <reason>` for Fallow

The `no-unnecessary-condition` rule cannot see variables assigned inside a callback, so it can call a reachable branch impossible. Check how the value changes before deleting the branch. Returning the value from the callback, or using a method such as `some`, usually makes the code clearer.

### Change a database schema

Edit the owning capability's schema. [Access](../capabilities/access/persistence/schema.ts) owns grants. [Workspaces](../capabilities/workspaces/persistence/schema.ts) owns Workspaces and project links. [Sources](../capabilities/sources/persistence/schema.ts) owns Sources and Records. The [application schema](../app/database/schema.ts) connects the grant and Source foreign keys to the Workspace table. Keep the [type generator](../app/database/types.ts) in sync with table ownership.

Run `vp run db:generate` and review the new SQL and snapshot in [the migration history](../app/database/migrations/). Keep applied migrations intact. Use `DATABASE_URL` to point `vp run db:types` at a migrated development database.

Run `vp run db:check` to check that each application table has one owner, lint migrations, compare a freshly migrated database with the declared schema and committed types, and verify an upgrade and restart with saved data. These tests use disposable clusters. For changes to existing tables, also test the upgrade from the previous schema with representative data.

### Work across module boundaries

Use relative imports inside a package. To use another package, declare a workspace dependency and import its public `@friction/…` entry point. Installation rejects cycles between packages, including development dependencies.

List each public entry point under `exports` in `package.json` and point it directly at a file. The [import rules](../boundaries.config.ts) apply to types and values. See the [codebase design](codebase.md) for allowed dependencies and entry points.

- A domain model in `core/` can use other domain models. To share one, point a package export directly at a file in `core/`. Keep orchestration and I/O out of that entry point. Use focused Effect imports such as `effect/Schema`.
- Put reusable test helpers in `testing.ts` or `testing/`. Only tests and test helpers can import them. Expose them to other packages through `./testing`.

Keep private implementation calls in `operations/`. Moving a re-export to a helper elsewhere in the capability does not make it public. Lint follows direct re-exports, local `const` aliases and namespace members, including object destructuring and awaited imports with literal paths. It stops at calls and function bodies. Review wrappers for authorization and transaction ownership and test those behaviors through the public operation.

Use `import type` declarations so lint can see type dependencies. To investigate a failure, run the relevant check on its own.

- `vp lint` checks import permissions and static file cycles.
- `vp exec fallow architecture --only-rules cycles --fail-on-issues` checks runtime cycles, re-exports and cycles between packages.
- `vp test run tools/dynamic-imports.test.ts` checks for paths back from a dynamic import, including through types.
- `vp test run tools/package-exports.test.ts` checks public entry points and test helper exports.
- `vp test run tools/dead-code.test.ts` checks for unused files, exports (including package entry points), runtime dependencies and stale Fallow suppressions. Check for callers that launch a file by path before removing it. Declare those executables in [Fallow's entry points](../.fallowrc.jsonc).
- `vp test run tools/module-boundaries.test.ts` exercises allowed and forbidden imports and re-exports in disposable workspaces.

## Commit and open a pull request

The [pre-commit hook](../.vite-hooks/pre-commit) formats staged files and runs lint. If lint fails, fix the violations and stage the changes again. The [commit-msg hook](../.vite-hooks/commit-msg) checks commit messages against [commitlint.config.ts](../commitlint.config.ts) with `FRICTION_LOCAL_COMMIT=1`, allowing `wip:`, `fixup!` and `squash!` checkpoints locally.

Follow the [commit and PR title conventions](development-workflow.md#managing-changes). Scopes are optional. Preserve the capitalization of names like GitHub. Test a PR title against the [commitlint rules](../commitlint.config.ts) locally without the local checkpoint exemptions:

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
- Run `vp test run tools/docs.test.ts` to check local Markdown links, heading anchors and observation filenames. Guides under `docs/` must be reachable by following links from `README.md` or `AGENTS.md`. Individual [observations](observations/) are exempt.
- Run `vp test run tools/safeguards.test.ts tools/lint.test.ts tools/effect.test.ts tools/module-boundaries.test.ts` to exercise verification, lint, Effect and import rules in disposable workspaces. When adding a rule, add code it should reject and accept to `tools/lint.test.ts` or `tools/effect.test.ts`.
- Test commit and PR title rules with `vp test run tools/commit-message.test.ts`.
- When updating Vite+, update `vite-plus` and match `@vitest/coverage-v8` and `@vitest/browser-playwright` in the [dependency catalog](../pnpm-workspace.yaml) to the Vitest version shown by `vp --version`, and update `VP_VERSION` and its installer SHA-256 `checksum` in [`setup`](../setup).
