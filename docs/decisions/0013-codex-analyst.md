# 13. Run the prototype analyst in Codex CLI

**Status:** Superseded by [decision 18](0018-coding-agent-analysts.md), 2026-12-25. Accepted, 2026-12-21.

## Context

[Owning the agent loop](0002-effect-ai-models.md) is the general rule. The prototype needed an analyst to develop Findings from Harbor's Records.

## Decision

Let the analyst in [`@friction/analysis`](../../capabilities/analysis/operations/analyze.ts) delegate its loop to Codex CLI. Friction prepares the inputs, limits execution, validates the result and renders the report. Nothing else may do this.

## Consequences

- Analysis needs a signed-in Codex CLI and uses its allowance.
- Friction doesn't control the analyst's loop as it does for Runs.
