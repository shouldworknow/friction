# Friction

Software can pass every test and still get in your way.

Friction aims to help developers understand and improve how humans and AI agents experience software.

The [first prototype](docs/product/prototype.md) explores how AI agents experience MCP servers.

The [documentation](docs/README.md) covers the product, the engineering and the decisions behind both. Friction is licensed under [Apache 2.0](LICENSE).

## Development

Run `./setup` from the repository root. If it installs Vite+ locally, run `source .vite-plus/env` in each new shell. Check the workspace with `vp run verify:all`.

See the [development guide](docs/engineering/development.md) for prerequisites, Git hooks and focused checks.

## Try the local app

Start the server and leave it running.

```sh
vp run friction serve
```

In a second terminal, open Friction in your browser. Create a Workspace, import a Codex or Claude Code session and follow what happened in it.

```sh
vp run friction open
```

Or work from the terminal: create a Workspace, import a session, look for the calls that failed and print how to let that agent read it.

```sh
vp run friction init
vp run friction import codex <session-id|path>
vp run friction records --failed
vp run friction setup codex
```

For Claude Code, use `import claude` and `setup claude`. Without a session, `import` offers the latest ones that the agent started in the current directory.

To have a coding agent look for Findings in what you imported, name the one you're signed in to. Add Source IDs to analyze only those, and `--question` to ask something specific.

```sh
vp run friction analyze --codex
```

This sends the masked Records to that agent's provider under your account and can take several minutes. Each Finding says what happened, where it went otherwise, why it matters and what might help. Why it matters and what might help are the analyst’s interpretation. Each Claim about what happened cites the Records behind it, one line per Source. Paste a line after `sources show` to open its Records. Friction saves the Investigation. In the browser, where you can also start and stop one, each Finding opens beside the Records it cites. In the terminal, `investigations list` shows every one, `investigations show` prints its Findings again and `investigations delete` deletes them. Removing a Source [keeps the Findings that cite it](docs/decisions/0021-saved-investigations.md), unless you delete them with it. Friction doesn't mask the question or the Findings, so don't put a credential in a question.

After you change something to address a Finding, import sessions in which agents used it. Then open the Finding in the browser and choose **Check a change**. Friction compares them with every Source its Investigation examined, and names Improvements and Regressions, or says that nothing changed or that [it can't tell](docs/decisions/0022-comparing-sources.md). This sends the Finding, your description of the change and the masked Records from both sides. Friction doesn't mask the description, so leave credentials out of that too. The commands above also show, list and delete these comparisons.

Records can hold text that others wrote, such as tool results. The analyst is told to treat them as data, and the commands it runs can't change files or reach the network. They also can't read Friction's data, this checkout, where Codex and Claude Code keep their sessions and sign-ins, or [the places in your home directory that Friction knows can hold credentials](capabilities/analysis/integrations/unreadable.ts), such as shell startup files and browser data. Analyses that run at the same time can't find each other's files, except in Claude Code when Friction runs as root on Linux. The commands can read other files on the machine, as your coding agent can. That includes a project's `.env` file and credentials kept anywhere else. Hiding files needs Codex CLI 0.133.0 or newer, and on Linux Claude Code needs `bubblewrap` and `socat` for its sandbox. Nobody has tested on macOS whether files stay hidden. [Nobody has yet compared](evals/README.md) these Findings with what your own agent finds over MCP.

Run `vp run friction help` for the other commands, including how to use Friction from another project.

[Evaluate an Investigation](evals/investigation/README.md) to compare answers from inline transcripts, searchable files, Friction MCP with or without the skill, and Friction’s `analyze` command.

## Try Harbor

After setup, run `vp run analyze` offline to explore five saved Runs of the [Harbor example](examples/harbor/README.md). Run `vp run compare` to see what changed when Harbor exposed remaining estimates. Each command prints a file URL. Open it and expand Evidence under a Claim to inspect its sources.

To collect fresh Records and generate Findings, follow the [live Investigation instructions](examples/harbor/README.md#run-a-live-investigation). This uses paid model calls.
