# CLI tests can't tell the terminal's environment from the server's

`analyze` sends the terminal's agent home to the server, so the analyst
signs in as the developer even when the server was started elsewhere. The
first test set `CODEX_HOME` and checked that the analyst received it. It
would have passed without the feature: the tests run the CLI and the server
in one process, so both read the same variable.

The second version left the variable unset and expected the agent's default
home. That told the two sides apart, but it pinned a behaviour that a review
showed to be wrong for Claude Code. The version that works sets a relative
path, which only the CLI resolves, so the analyst gets an absolute path only
if the CLI sent it. Only a comment says why the path is relative.

The same gap applies to any behaviour that depends on the two sides
disagreeing: ports, data directories, agent homes, the working directory.
`import` passes an agent home the same way.

A test server that takes its own environment, or runs in a child process,
would let a test give the two sides different values and say so directly.
