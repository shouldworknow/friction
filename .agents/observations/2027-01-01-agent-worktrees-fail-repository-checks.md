# An agent's worktree inside the checkout fails repository-wide checks

A reviewer worked in its own worktree, which Claude Code puts under
`.claude/worktrees/`. Git doesn't ignore that directory, and neither do our
tools. While the reviewer ran, `vp check` in the main checkout reported over
1,000 errors in 1,857 files instead of none in about 900, such as
`boundaries(no-unknown-files)`. Vitest also ran the worktree's copy of the tests
we named.

Two changes looked broken that weren't. Removing the worktree fixed both. We
passed `--exclude '.claude/**'` to Vitest meanwhile, and checked only the changed
files with `vp check`.

Ignoring `.claude/worktrees/` in Git, lint, Vitest and the boundaries
configuration would let reviewers work in parallel. That changes verification
tooling, so it needs the maintainer's agreement.
