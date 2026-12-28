# Development guide

How to set up, check and submit a change to Friction. See [codebase design](codebase.md) for where a change belongs.

## Set up a checkout

Run `./setup` from the root of each checkout. The first run needs network access. If setup installs Vite+ locally, run `source .vite-plus/env` in each new shell. Setup leaves your shell profiles unchanged.

It supports macOS and glibc-based Linux on ARM64 and x64, and needs Bash, curl, tar and either shasum or GNU coreutils. To run Friction as root on Linux, you also need `unshare` and permission to create user namespaces. On minimal Debian or Ubuntu images, install `ca-certificates`, `curl` and `libatomic1`.

Setup also installs [Git hooks](../../.vite-hooks/), unless Git already uses others or you run `VP_GIT_HOOKS=0 ./setup`. Manage them with `vp hooks status`, `enable` and `disable`. Disabling them affects every worktree of the clone.

### Run a development instance

Run `vp run dev` to start a separate Friction for this checkout and `vp run friction --dev` for its CLI commands. It listens on port 4784 and keeps its data in `.friction/`. Set `FRICTION_DEV_PORT` and `FRICTION_DEV_DATA_DIR` to change them, using the same values for the server and the CLI.

`vp run friction --dev open` opens its web application, which updates in the browser as you change [its pages](../../interfaces/web/src/) or the design system. Updates use the server's port plus 20,000, or minus 20,000 above 45535.

### Use a local secret across worktrees

Only live experiments need a secret. Install [fnox](https://fnox.jdx.dev/), then run this at the repository root and enter the Anthropic key at the hidden prompt.

```sh
fnox set FRICTION_ANTHROPIC_API_KEY --provider keychain
```

All worktrees share this [keychain](https://fnox.jdx.dev/providers/keychain) entry, so set it once and expect a rotation to affect them all. `fnox check --strict --all` confirms access without printing the key. Use `fnox exec -- <command>` only for a trusted command that needs it. Keep secrets out of Git.

## Check a change

| Command                | Use                                                                          |
| ---------------------- | ---------------------------------------------------------------------------- |
| `vp check`             | Formatting, lint and types                                                   |
| `vp fmt <path>`        | Format a file                                                                |
| `vp test run <path>`   | Run some tests once                                                          |
| `vp run check:changed` | Static checks and the tests your change could affect. Run it before pushing. |
| `vp run verify`        | Everything CI runs on a pull request like yours                              |
| `vp run verify:all`    | Everything the merge queue runs, stories included                            |

CI is the full check, and it runs when you open a pull request and each time you push to it. Fetch `main`, run `check:changed`, push, and carry on while CI runs. Run `verify` when CI can't answer your question, such as while you reproduce its failure or change the checks themselves.

`check:changed` finds tests by following imports from the files that differ from `origin/main`. It misses a test that reaches your change by starting a program or reading a file, so run that test yourself if you know of one. It can't tell which tests an updated dependency affects. It also leaves out the design system's stories, so run the ones for a component you changed. A change to any `package.json` or Vite configuration selects every unit test.

Like CI on a pull request, `verify` leaves the stories out if your change can't affect them. When stories run, they compare screenshots only in the [reference browser](../../foundations/design-system/README.md#check-how-it-looks), which needs Docker. Without it, the last step fails on three functions in `.storybook/vitest.setup.ts`, because the code that takes screenshots never runs. If those are the only failures, leave them to CI.

To check whether your tests would catch a mistake, commit your changes and run `vp exec fallow mutation --base origin/main`. It makes small changes to the code you changed and reports the ones no test notices. Add `--plan` to see them without running tests, or `--max-mutants <n>` to limit a long run.

### Fix a failing check

Treat a failure as a question about the design. Splitting a readable function, or sharing code that only looks alike, can satisfy a check and leave the code worse.

- **CRAP** means a complex function has little coverage. Test the behavior that matters or simplify the function. Then run `vp test run --coverage` followed by `vp exec fallow health --complexity`.
- **Unmatched coverage** means Fallow found no measurement for a function. Check that [Vitest includes the file](../../vite.config.ts) and that the report is current.
- **Cognitive complexity** usually means nesting. Look for a simpler structure before extracting a helper.
- **Duplication** matters when the copies express the same decision. Run `vp exec fallow duplication` to see them.
- **Coverage of `core/`** must be complete. Question a branch that no test can reach.
- **`no-unnecessary-condition`** can't see variables assigned inside a callback, so it may call a reachable branch impossible. Return the value from the callback instead.

### Suppress a check

A suppression needs a person's agreement and a reason. Keep it narrow and name the rule.

- `// oxlint-disable-next-line <rule> -- <reason>` for lint
- `// @ts-expect-error <reason>` for types
- `// @effect-diagnostics-next-line <rule>:off -- <reason>` for Effect, with one rule per comment. The tool also reads directives inside strings, so split the name in test fixtures.
- `// fallow-ignore-next-line complexity -- <reason>` for Fallow

### Change a database schema

1. Edit the schema of the capability that owns the table. The [application schema](../../app/database/schema.ts) connects tables across capabilities, and the [type generator](../../app/database/types.ts) must match table ownership.
2. Give a new table a [Workspace policy](../../foundations/database/isolation.ts).
3. Run `vp run db:generate` and review the new SQL and snapshot in [the migration history](../../app/database/migrations/). Grant the application role only the operations it needs on a new table. Never edit an applied migration.
4. Run `vp run db:types` with `DATABASE_URL` set to a migrated development database.
5. Run `vp run db:check`. For a change to an existing table, also test the upgrade with representative data.

### Work across module boundaries

Use relative imports inside a package. To use another package, declare a workspace dependency and import its public `@friction/…` entry point. List each entry point under `exports` in `package.json` and point it directly at a file. Use `import type` so lint can see type dependencies.

Keep private implementation calls in `operations/`. Lint can't see through function calls, so review wrappers for authorization and transaction ownership and test them through the public operation.

To investigate a failure, run its check alone.

| Check                                                                | Finds                                                |
| -------------------------------------------------------------------- | ---------------------------------------------------- |
| `vp lint`                                                            | Forbidden imports and static cycles between files    |
| `vp exec fallow architecture --only-rules cycles --fail-on-findings` | Runtime cycles and cycles between packages           |
| `vp test run tools/checks/dynamic-imports.test.ts`                   | Cycles through dynamic imports                       |
| `vp test run tools/checks/package-exports.test.ts`                   | Invalid entry points and test helper exports         |
| `vp test run tools/checks/dead-code.test.ts`                         | Unused files, exports, dependencies and suppressions |

Before removing a file reported as unused, check for callers that launch it by path. Declare those in [Fallow's entry points](../../.fallowrc.jsonc).

## Write documentation

Write for a specific reader and purpose. Prefer revising a page to adding one, and leave out what the code, configuration or generated references already say. Give each decision or instruction one home and link to it:

- **A rule a check can enforce:** lint or a test.
- **Guidance for one area:** the README beside its code.
- **A procedure:** a [skill](../../.agents/skills/).
- **A decision:** an [ADR](../decisions/README.md).
- **`AGENTS.md`:** only what almost every task needs, or a rule that is costly to break. Add a line after an agent has failed without it. It is limited to 300 words, and raising the limit needs a person's agreement.

## Submit a change

Before opening a pull request or pushing new code to one, [review the whole change](../../.agents/skills/code-review/SKILL.md) yourself.

Every change to `main` goes through a pull request with one outcome that can be reviewed and verified alone. Include its tests and documentation. Prefer independent pull requests, and use GitHub's native stacks for dependent ones.

Use [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) for commits and pull request titles. `wip:`, `fixup!` and `squash!` are for local checkpoints only. To test a title:

```sh
printf '%s\n' 'docs: simplify the development guide' | vp exec commitlint
```

### Describe it

Write for a developer who finds the change months later. The title and description become the squash commit. Aim for 200 words and stay under 300, even for a large feature.

After changing a pull request's base branch, update the branch so CI runs against the new base.

Explain the problem, what now behaves differently and why you chose this approach. Name the risks and limitations that will still matter after merging, and sum up in a sentence or two what shows that the change works. Keep the description accurate as the change evolves.

Leave out routine check results, accounts of the work, temporary status and what the README or code already says. These belong elsewhere:

- **Detailed evidence**, such as measurements and command output: a comment on the pull request.
- **Questions for the maintainer:** your message that the pull request is ready.

### Get it merged

Choose **Merge when ready** to add a pull request to the merge queue, which tests it against the latest `main` before merging it. There's no need to update the branch first unless it conflicts.

A person authorizes every change to `main`. Agents can open and update pull requests within the agreed scope, and merge only what a person has approved. A substantive revision needs fresh approval, and so do the pull requests that depend on it.

Rewrite only branches you own. If you find work you didn't expect, stop and coordinate.

When `main` breaks, restore it before merging anything else. Fix forward if the remedy is clear and low-risk. Otherwise revert.

### Protect the safeguards

Get explicit agreement before weakening a check, and put that change in its own pull request. Skipping or quarantining a test counts as weakening. Use a retry to diagnose a failure, not to get past it.

Changes to agent guidance, verification tooling and policies also need explicit acknowledgment. So do new production dependencies, frameworks, infrastructure and privileged install scripts.

Don't run agents or CI on outside contributions without a maintainer's approval.

## Change the tooling

- **Setup and hooks:** commit your changes, then run `./tools/setup/test-setup.sh`. It needs network access.
- **Lint and Effect rules:** add code the rule should reject and accept to `tools/checks/lint.test.ts` or `tools/checks/effect.test.ts`.
- **Documentation:** `vp test run tools/docs/docs.test.ts` checks links, anchors, observation names and the length of `AGENTS.md`. Every page in `docs/` must be reachable from `README.md` or `AGENTS.md`.
- **Vite+:** update `vite-plus`, then match `@vitest/coverage-v8` and `@vitest/browser-playwright` in the [catalog](../../pnpm-workspace.yaml) to the Vitest version from `vp --version`. Update `VP_VERSION` in [`setup`](../../setup), and `checksum` if the installer changed. Renovate updates `VP_VERSION` but not `checksum`.
