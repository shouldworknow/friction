# Seeing a time limit in the real CLI means waiting it out

Two fixes to `analyze` changed what the CLI says when time runs out: the
analyst's limit of 6 minutes a session, and the 13 minutes the CLI waits
for the server. Tests reach both in a moment, with fake timers and a
shortened `AbortSignal.timeout`. Looking at the real CLI against a
development instance took 6 and 13 minutes of waiting, because both
limits are constants. The second also needed the server paused with
`SIGSTOP`, since a working server answers before the CLI gives up.

Preparing that instance took a helper script as well. `import` needs an
interactive terminal, so a script can't save a session through the CLI.
The helper called the same request the tests use.

A development instance that reads its time limits from the environment,
and a way to import without a terminal in development, would make a look
at the real CLI as quick as the tests.
