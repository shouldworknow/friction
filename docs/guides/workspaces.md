# Run Friction and create a Workspace

This guide gets Friction running on your machine and gives your project a [Workspace](../glossary.md#making-sense-of-evidence), where its imported Records live. Friction runs from a checkout of this repository, so [set one up](../development.md#set-up-a-checkout) first.

## Start the server

Run this from the Friction checkout and keep the terminal open. If `vp` isn't found, run `source .vite-plus/env` there first, in this and any new terminal.

```sh
vp run friction serve
```

The server is ready when it prints its address. It runs its own PostgreSQL, and Ctrl-C stops both. After updating the checkout, restart the server so it matches the CLI.

## Use the CLI from your project

Friction picks a Workspace based on the directory you run it from. In a second terminal, define a `friction` command from the Friction checkout, then change to your project.

```sh
friction_node=$(node -p 'process.execPath')
friction_cli="$PWD/app/entrypoints/cli.ts"
friction() { "$friction_node" "$friction_cli" "$@"; }

cd /path/to/your/project
friction init
```

`init` creates a Workspace named after the project and links the two. To use one Workspace for several projects, [share it](#share-a-workspace-between-projects) instead. Running it again returns the same Workspace. The `friction` command lasts until you close the terminal. The other guides use it too.

All worktrees of a repository share its Workspace. A separate clone needs its own link. Outside Git, the link belongs to the exact directory. If you move a project, link it again with `workspace link`.

## Share a Workspace between projects

Create the Workspace once, then link it from each project.

```sh
friction workspace create "Review team"
friction workspace link "Review team"
```

Linking replaces the project's previous default and leaves the old Workspace in place. Names are case-sensitive.

Use `friction workspace current` to check which Workspace a project uses and `friction workspace list` to see them all. To use another Workspace for a single command, add `--workspace "Review team"`. The `import`, `sources`, `access` and `workspace current` commands accept it.

## Change the port or data directory

Friction listens on port 4783 and keeps its data in `~/.local/share/friction/`. Set `FRICTION_PORT` and `FRICTION_DATA_DIR` to change them, using the same values for the server and the CLI.

The data directory holds your Records and the credentials that protect them. Keep it accessible only to your user. Any process that can read it has full access to Friction.

## Recover from a startup failure

**`developer.token` is missing.** Restart Friction with the same data directory. It creates a new token and keeps your Workspaces and project links.

**`developer.token` is rejected.** Check that you own the file, that only you can read it and that its contents are intact.

**The database is missing.** Friction stops if it finds `developer.token` without a database. Check that the disk is mounted or restore the original `postgres/` directory.

**Friction cannot verify the database's environment.** The database is from an older version, or its first startup was interrupted. Friction can't migrate it. Leave the directory as it is and set `FRICTION_DATA_DIR` to a new one to start empty.

## Next

[Import a Codex session](codex-sessions.md) to give the Workspace something to investigate.
