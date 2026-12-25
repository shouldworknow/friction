# Tests of an analyst's sandbox check its arguments, never the sandbox

The analyst tests replace Codex CLI and Claude Code with stand-ins that
record how they were started. They can show that Friction asked for a
sandbox. They can't show that the sandbox does what the arguments suggest.

Hiding files from the Codex analyst showed the gap twice. `--sandbox
read-only` let a command read every file, which nothing in the tests or the
flag's name said. And with a permissions profile added beside the flag,
Codex let the flag win and read the denied paths without an error. A test
that checked for the profile's arguments would have passed either way.

What settled both was running the real program with only its model replaced.
A wrapper named `codex` pointed it at a local server that answered as the
model would and asked for one command, `cat` on a marker file in each hidden
place. A second wrapper did the same for `claude`. Friction's own analyst
code then ran against both, and the next request showed what each command
had been able to read. No allowance was spent. The same run showed that
Claude Code keeps its file tools inside the working directory, so only its
shell needed paths hidden.

The servers and wrappers were written for the occasion and thrown away, so
the next change to an analyst's arguments is again checked only by
stand-ins. A kept version of this check could run where the real programs
are installed and skip elsewhere. It would also catch a new release of
either agent changing what its sandbox allows.
