# 18. Run the analyst in Codex CLI or Claude Code

**Status:** Accepted, 2026-12-25. Supersedes [decision 13](0013-codex-analyst.md).

## Context

[Owning the agent loop](0002-effect-ai-models.md) is the general rule, and [decision 13](0013-codex-analyst.md) let only Codex CLI run the analyst's loop. A developer who has only Claude Code couldn't analyze anything live. Evaluations already ran the analyst in it. In one live try each, it produced a valid Analysis of Harbor's Baseline and a valid Comparison.

## Decision

Let the analyst in [`@friction/analysis`](../../capabilities/analysis/operations/analysts.ts) delegate its loop to Codex CLI or Claude Code. Codex stays the default. Friction prepares the same inputs, limits execution, validates the result and renders the report for both. Nothing else may do this.

## Consequences

- A developer can analyze with whichever of the two they're signed in to. It uses that account's allowance.
- Friction doesn't control the analyst's loop as it does for Runs.
- A different model runs a different loop, so Findings can differ between the two. Each report names its analyst. Check changes to the prompt with both.
- Claude Code reads the Records through a sandboxed shell, which needs `bubblewrap` and `socat` on Linux.
- Each agent's own sandbox keeps the analyst from [files it has no reason to read](../../capabilities/analysis/integrations/unreadable.ts). Codex CLI hides files only from version 0.180.0, so Friction refuses an older one.
- Revisit this if keeping two analysts costs more than it helps, or when Friction owns the loop.
