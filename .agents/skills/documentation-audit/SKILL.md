---
name: documentation-audit
description: Audit repository documentation periodically for domain language drift, staleness, duplication and resolved observations. Use for scheduled or holistic documentation sweeps.
---

# Documentation audit

Keep Friction’s documentation accurate, concise and aligned with the domain model as the repository evolves.

Deterministic checks in [`tools/docs.ts`](../../../tools/docs.ts) and [`tools/toolchain.ts`](../../../tools/toolchain.ts) already enforce links, anchors, reachability, observation filenames and Vite+ pins via `vp run verify`. Focus this audit on drift that requires judgment.

## Gate before auditing

- Check for an already-open audit pull request (branch prefix `docs/audit-`) or open `Documentation audit:` issue. If one is open, stop so work does not pile up.
- Check whether commits landed on `main` since the last merged `docs/audit-*` pull request (or the last 7 days if none exists) touching `docs/`, `README.md`, `AGENTS.md`, `.agents/`, `capabilities/`, `evals/`, `examples/`, `infrastructure/`, `package.json`, `pnpm-workspace.yaml` or `setup`. If nothing relevant changed, stop quietly.

## Audit the documentation

- **Domain language.** Cross-check `docs/`, READMEs and code against [the glossary](../../../docs/glossary.md). Look for terms whose meaning shifted, newly established domain concepts missing from the glossary or inconsistent capitalization.
- **Accuracy and framing.** Compare docs against the current codebase and configuration. Flag stale tense, commands or flags that no longer match behavior and target-state docs that blur what is active today.
- **Conciseness and ownership.** Apply the documentation lens from [code-review](../code-review/SKILL.md): cut prose that repeats code, configuration or command output, and keep each instruction in one authoritative home.
- **Resolved observations.** Review [`docs/observations/`](../../../docs/observations/) against the current repository and identify entries whose friction has been resolved or superseded.

## Decide whether to act

Substantiate every finding against the actual files, configuration or commands. Ignore minor phrasing preferences and speculative suggestions.

Earn attention: if there are no substantive findings, stop quietly without opening a pull request or issue.

## Separate routine fixes from consequential decisions

- **Routine fixes** (inaccurate commands, stale tense, target-vs.-active clarity, duplicated prose in READMEs, retiring resolved observations): create branch `docs/audit-YYYY-MM-DD` from `main`, apply the edits, run `vp run verify` and open **one draft pull request** labeled `documentation` following [development-workflow.md](../../../docs/development-workflow.md#managing-changes). Keep the description to two or three plain paragraphs explaining _why_ and any non-obvious trade-offs.
- **Consequential changes** (glossary additions or redefinitions, architectural or policy shifts and any edits to `AGENTS.md` or `.agents/`): do not mix them into the routine draft pull request. Open **one concise GitHub Issue** titled `Documentation audit: <summary>` labeled `documentation` with the evidence and a concrete recommendation so a maintainer can decide and explicitly acknowledge guidance or policy changes per [development-workflow.md](../../../docs/development-workflow.md#repository-maintenance).
