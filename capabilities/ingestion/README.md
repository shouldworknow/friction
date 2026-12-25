# Codex session ingestion

Use [`openCodexImports`](index.ts) within a runtime scope. The [integration tests](../../app/tests/imports/codex-import.test.ts) show how to preview a selected session and confirm a masked snapshot. For terminal usage, see [Try the local app](../../README.md#try-the-local-app).

A developer selects one regular file by absolute path or a full session UUID. For a UUID, Ingestion looks for one matching rollout under `$CODEX_HOME/sessions` (by default `~/.codex/sessions`), using the terminal's setting rather than the server's, and checks the session header before projecting Records. A revert can leave several files for the same conversation. If more than one matches, select the intended file by path. No background collection runs.

Use an uncompressed UTF-8 JSONL rollout with a `session_meta` header and Codex’s paginated history format (`item_completed` events). Legacy message streams and compressed `.jsonl.zst` files are unsupported. Compressed files still count when checking for ambiguous selections.

The importer reads completed turns from Codex event messages. It keeps user requests, visible agent messages and MCP Actions with their Feedback. It excludes private reasoning and separate shell and file operation streams. Visible messages may still describe those operations. An interrupted turn between completed turns leaves an omission Record. An unfinished tail waits for a later import. Standalone context compaction contributes no conversation Records. Turn numbers still refer to the original session. If Codex replaced oversized MCP arguments with `null`, the Action retains `null` and stays linked to its Feedback.

## Masking policy

[Kingfisher](integrations/kingfisher.ts) scans locally without contacting providers. Friction combines high and medium confidence matches with contextual detections in prose, structured fields and embedded JSON. It also masks recognized email addresses and home directory paths. If the scanner fails, import stops. Uninspectable fields can be omitted.

The [session redactor](operations/redaction/session.ts) looks for copies before and after each detected credential, before truncating large Records. A password in a later Action can therefore mask an earlier echo in Feedback. Every credential uses the same `[REDACTED]` marker. Matching markers tell you nothing about whether two values were equal.

For ordinary text copies, four or more Unicode code points match even within identifiers. Shorter copies need identifier boundaries. Short punctuation or whitespace values must fill a field. Numeric JSON values match exactly. Signed URLs and one-time passcodes have additional handling. These rules limit accidental masking of useful Evidence and can leave some copies visible.

A credential after a command option is masked, as in `--password value` or the list `["--password", "value"]`. A plain lowercase word in the middle of a sentence or command stays visible, because prose names options too. Inside a quoted command argument, a value ends where the next assignment begins.

Masking is best effort. Review the additions and the Workspace's active grants before confirming. Reimport can flag possible earlier disclosures by Record reference. It never silently edits a saved Record.

## Review and storage

Inspection returns only masked additions. An active preview expires after ten minutes of inactivity. Confirmation consumes it and asks [Sources](../../docs/engineering/codebase.md#workspace-data-and-access) to recheck the destination and saved history. Changes to the transcript after preview require another import.

Run `vp test run capabilities/ingestion app/tests/imports/codex-import.test.ts` to exercise masking and persistence. Use the [redaction benchmark](testing/redaction-benchmark/README.md) to inspect detection and Evidence preservation separately.
