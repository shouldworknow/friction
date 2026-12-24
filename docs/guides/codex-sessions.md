# Import a Codex session

Importing a session saves a masked copy of it as a [Source](../glossary.md#making-sense-of-evidence) in your Workspace. Before you start, [run Friction and create a Workspace](workspaces.md). The commands below use the `friction` command defined there.

## Choose a session

From your project, pass the session's full UUID or the path to its JSONL file.

```sh
friction import codex "$session_id"
friction import codex ./rollout.jsonl
```

Friction looks for UUIDs in `~/.codex/sessions`, or in `$CODEX_HOME/sessions` if `CODEX_HOME` was set when the server started. If several files match, pass the path of the one you want. See [what Friction reads and masks](../../capabilities/ingestion/README.md) for the supported format.

## Review before saving

**Automatic masking can miss sensitive information.** Nothing is saved until you confirm, so read the Records first. The preview names the destination Workspace and every client that will be able to read them.

- Press `r`, then Enter, to start reviewing. While the prompt offers `[n]ext`, use `n` for the next page.
- Type `save` to accept every Record, including any you haven't viewed.
- Press Enter on an empty line to cancel. Any other input cancels too, including `n` on the last page.

If the preview expires or the Workspace changes in the meantime, run the import again.

## Add later turns

Import the same session again to add the turns completed since. Friction skips what it already has. If the new transcript contradicts the saved history, it changes nothing.

## Respond to a possible disclosure

Friction may warn that credentials were saved by an earlier import.

1. Run the printed command to inspect the cited Records.
2. Rotate any exposed credentials.
3. Review [who has access](codex-access.md#review-or-revoke-access) to the Workspace.
4. Before removing the Source, check that a sanitized replacement is really clean. Importing the original again can save the same text.

## Inspect or remove a Source

Friction gives each Source an ID that starts with `src_`. Find it with `sources list`.

```sh
friction sources list
friction sources show "$source_id"
friction sources show "${source_id}.R3"
friction sources remove "$source_id"
```

Add a Record number such as `.R3` to open a single Record. This is also how Friction cites Evidence. If you redirect the output of `show` to a file, it contains everything you selected, so keep the file private.

`remove` asks you to type `remove` to confirm. Removing a Source deletes its Records from this Workspace and breaks any citations to them. The original transcript and copies in other Workspaces stay. Importing the session again creates a Source with a new ID.

## Next

[Let Codex investigate your Sources](codex-access.md).
