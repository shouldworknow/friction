# CI never runs the analysts' real sandboxes

Most analyst tests replace Codex CLI and Claude Code with stand-ins that
record how they were started. They can show that Friction asked for a
sandbox. They can't show that the sandbox does what the arguments suggest.

That gap has mattered three times. `--sandbox read-only` let Codex read every
file. With a permissions profile added beside that flag, Codex let the flag
win without an error. And hiding a path that is a link kept Codex from
starting on Linux, which would have broken analysis for anyone who links to
their `~/.claude`.

[A test](../../capabilities/analysis/tests/sandbox.test.ts) now runs the real
programs with only their model replaced, and spends no allowance. It skips an
agent that isn't installed, so CI skips both. A new release of either could
change what its sandbox allows, and nobody would know until a developer who has
that release runs the tests. Nobody has run it on macOS yet.

Installing both in a scheduled CI job would close this.
