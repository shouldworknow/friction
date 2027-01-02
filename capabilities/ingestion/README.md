# Session ingestion

Use [`openSessionImports`](index.ts) within a runtime scope. The integration tests show how to [preview a selected session and confirm a masked snapshot](../../app/tests/imports/codex-import.test.ts). For terminal usage, see [Try the local app](../../README.md#try-the-local-app).

A developer selects one regular file by absolute path or a full session UUID. Ingestion looks for a UUID in the terminal’s agent directory, even if the server uses another. No background collection runs. If several files match a UUID, select the intended one by path. Files must be uncompressed UTF-8 JSONL.

With neither, `import` offers the ten latest sessions that the agent started in the terminal’s directory or below it. Each shows when its file last changed, how many turns it completed and the start of its first request. Sessions with nothing to import yet are counted and left out. Ingestion stops after reading 30 sessions from that directory, so select an older one by UUID or path.

Those requests are masked without the rest of their sessions. A credential that Friction recognizes only from a later Record can still appear in the list, which goes to the developer’s terminal or browser and isn’t saved. A browser’s list shows the fully masked request once the session was reviewed, until the server stops.

The web app has no directory of its own, so [`everywhere`](operations/everywhere.ts) lists the 50 latest sessions of both agents, whichever directory they started in. Once the scanner has started, it reads for about two seconds, or five when searching titles and directories, and looks at the 5,000 files of each agent that changed last. It remembers what it read, so asking again reads further, which the page does until the list is full. A listed session gets a random ID until the server stops. A browser can review only those sessions and can’t name a file.

The importer reads completed turns. It keeps user requests, visible agent messages and MCP Actions with their Feedback. It excludes private reasoning and separate shell and file operations. Visible messages may still describe those operations. An interrupted turn between completed turns leaves an omission Record. An unfinished tail waits for a later import. Turn numbers refer to the original session.

To support another coding agent, read its transcripts in `core/`, find its files in `integrations/` and describe both in a [`SessionFormat`](operations/session/formats.ts). Masking, omissions and review are shared.

## Codex

For a UUID, Ingestion looks for one matching rollout under `$CODEX_HOME/sessions` (by default `~/.codex/sessions`) and checks the session header before projecting Records. A revert can leave several files for the same conversation. The header’s `cwd` says where a session started.

The file needs a `session_meta` header and Codex’s paginated history format (`item_completed` events). Legacy message streams and compressed `.jsonl.zst` files are unsupported. Compressed files still count when checking for ambiguous selections.

Standalone context compaction contributes no conversation Records. If Codex replaced oversized MCP arguments with `null`, the Action retains `null` and stays linked to its Feedback.

## Claude Code

For a UUID, Ingestion looks for `projects/*/<session-id>.jsonl` under `$CLAUDE_CONFIG_DIR` (by default `~/.claude`). The first entry with a `cwd` says where a session started. Claude Code [doesn’t keep this format stable](https://code.claude.com/docs/en/sessions). The importer was checked against sessions from version 2.1.358.

- **Turns.** The file doesn’t mark where turns end. A turn is complete once the agent answers and every MCP call has a result. Work that continues after an answer, such as after a hook, counts as a new turn.
- **Rewinds.** Claude Code keeps rewound turns in the same file, and so does the importer. Their Actions did happen, but the agent no longer remembered them.
- **Order.** Claude Code can save a result while the agent is still choosing other calls in the same response. Feedback comes after all of those Actions, because the agent hadn’t seen it yet.
- **Requests.** Messages sent while the agent works, goals and skills run by the developer are requests. When a skill runs in the background, its request is an omission and its answer is a later turn without a request. Shell output, notifications and other text that Claude Code writes as the user are left out.
- **Refused calls.** A refused call looks like failed Feedback, and its text says who refused it. If the refusal also stopped the agent, the turn is an interrupted one.
- **Subagents.** Their conversations are left out, including any MCP calls they made.

## Masking policy

[Kingfisher](integrations/kingfisher.ts) scans locally without contacting providers. Its first start on a computer compiles its rules, which took 40 seconds in a trial, so `serve` starts it in the background. Friction combines high and medium confidence matches with [its own rules](core/redaction/rules) for prose, structured fields and embedded JSON. Some [provider tokens](core/redaction/rules/provider-tokens.ts) and [credentials in curl commands](core/redaction/rules/curl.ts) have a rule of their own, because the scanner misses some of them. It also masks recognized email addresses and home directory paths. If the scanner fails, import stops. Uninspectable fields can be omitted. Attachments and MCP `_meta` are left out of tool calls and of JSON that Friction can read in a text, whether a field has that name or a `name` or `key` beside its `value` says so.

The [session redactor](operations/redaction/session.ts) looks for copies before and after each detected credential, before truncating large Records. A password in a later Action can therefore mask an earlier echo in Feedback. Every credential uses the same `[REDACTED]` marker. Matching markers tell you nothing about whether two values were equal.

For ordinary text copies, four or more Unicode code points match even within identifiers. Shorter copies need identifier boundaries. Short punctuation or whitespace values must fill a field. Numeric JSON values match exactly. Signed URLs and one-time passcodes have additional handling. These rules limit accidental masking of useful Evidence and can leave some copies visible.

A field, label or option is recognized by how its name ends, such as `DJANGO_SECRET_KEY`, `DB_PASS`, `SESSION_COOKIE` or `PRIVATE_KEY_PEM`. A field named only `pass` stays visible, because it usually holds a result. So does `accessKey`, which React uses for keyboard shortcuts. A setting such as `secure_cookie=true` or `use_only_cookies` stays visible too.

A credential after a command option is masked, as in `--password value` or the list `["--password", "value"]`. Prose names options too, so a plain lowercase word in the middle of a line is masked only if the line reads as a command, as in `psql --password example production_db`. Inside a quoted command argument, a value ends where the next assignment begins.

Masking is best effort. Review the additions and the Workspace's active grants before confirming. Reimport can flag possible earlier disclosures by Record reference. It never silently edits a saved Record.

## Review and storage

Inspection returns only masked additions. An active preview expires after ten minutes of inactivity, or once ten others were used more recently, in a terminal or a browser. Confirmation consumes it and asks [Sources](../../docs/engineering/codebase.md#workspace-data-and-access) to recheck the destination and saved history. Changes to the transcript after preview require another import.

Run `vp test run capabilities/ingestion app/tests/imports/codex-import.test.ts app/tests/imports/claude-import.test.ts` to exercise masking and persistence. Use the [redaction benchmark](testing/redaction-benchmark/README.md) to inspect detection and Evidence preservation separately.

## Where code belongs

- **`core/`** holds what follows from a transcript’s text alone. What Friction knows of each agent’s format is in [`core/codex`](core/codex) and [`core/claude`](core/claude), and the turns and Records that both become are in [`core/session`](core/session). [`core/redaction`](core/redaction) decides what a piece of text or a field’s name gives away, and how to mask it.
- **`operations/`** reads, masks and reviews sessions. [`operations/redaction`](operations/redaction) applies the masking rules to a whole session: it finds the texts in each field and embedded document, scans them and looks for copies of every credential. These steps depend on each other, on the scanner and on a JSON parser that `core/` can’t import, so even the pure ones stay here.
- **`integrations/`** knows where each agent keeps its files and how it names them. It finds and reads them, and runs the scanner.
