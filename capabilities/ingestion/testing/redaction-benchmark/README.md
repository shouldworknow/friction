# Redaction benchmark

The [regression tests](regression.test.ts) and benchmark run the [session redactor](../../operations/redaction/session.ts) used by the Codex importer, with [Kingfisher](../../integrations/kingfisher.ts) offline. Each scenario is an isolated session. All inputs are synthetic. No Friction server or imported Sources are needed.

## Run the regression tests

From the repository root, run `vp test run capabilities/ingestion/testing/redaction-benchmark/regression.test.ts`. These tests also run during `vp run verify`. They check every annotation in the curated cases, seeded variations, [provider probes](cases/providers.ts) and their variants in punctuation and markup. The [dataset tests](cases/dataset.test.ts) validate annotations and family isolation without sending the holdout to the scanner.

## Inspect a report

Run the contextual suites, provider suites and previously exercised cases separately from the repository root.

```sh
node capabilities/ingestion/testing/redaction-benchmark/cli.ts --check
node capabilities/ingestion/testing/redaction-benchmark/cli.ts --providers --check
node capabilities/ingestion/testing/redaction-benchmark/cli.ts --exercised --check
```

The report gives the redaction and Kingfisher versions, dataset revision and generation seed where applicable. Record the Git revision and any uncommitted changes when sharing results. Failures identify the case, unit and check without printing the sensitive value. A unit represents one message, MCP Action or MCP Feedback. A count of `0/0` means no examples applied.

- Hard checks fail if known or possible credentials remain visible, sensitive values appear elsewhere in the suite or in detection metadata, or required structure or diagnostics are lost.
- Review personal information, preservation and missed or unexpected possible credential locations separately. The regression tests enforce these too. Multiple reasons for a single mask count as one location.
- With `--check`, a failed hard check sets exit status 1. Without it, a completed report exits with 0.
- Invalid arguments or scanner failures exit with 2. The scanner must return both possible credential locations and redaction metadata for every unit. Either list may be empty. A missing list is a scanner failure.

These checks measure the annotated examples. Run the [import and persistence tests](../../../../app/tests/imports/codex-import.test.ts) separately with `vp test run app/tests/imports/codex-import.test.ts`.

## Reserve the holdout

The [previously exercised cases](cases/exercised.ts) retain their original annotations for repeat comparisons. The original seven cases and six later cases are reported separately. The tunnel peering examples moved to the regression suite after a missed pre-shared key. Review missed locations even if hard checks pass.

Only run `node capabilities/ingestion/testing/redaction-benchmark/cli.ts --holdout --check` when the implementation is ready for an independent check. Keep reserved inputs, expectations and reports out of tuning. Earlier runs informed fixes for signed URLs, cookie attributes, invitation codes and one-time passcodes.

When a failure guides a fix, move its whole family into [curated cases](cases/curated.ts) and reserve a fresh family. Keep generated variations with their original family.

## Add a regression

Reconstruct failures with fictional values. Pair sensitive examples with legitimate identifiers and useful diagnostics. Use [complete interactions](cases/cases.ts) for most cases, snippets for isolated formatting rules and sessions for copies across Records. Use [seeded variations](cases/generate.ts) to exercise differences in escaping, whitespace and MCP block boundaries.

Follow the [redaction policy](../../README.md#masking-policy) when annotating each target.

| Expectation | What to check                                                          |
| ----------- | ---------------------------------------------------------------------- |
| `redact`    | Mask the value wherever it occurs, including continuations.            |
| `flag`      | Mask the possible credential and identify its original field and span. |
| `preserve`  | Keep useful content intact in its original field.                      |

Use `at` for a JSON Pointer, omit it for plain text and prefix it with `#` for a document decoded according to `embedded`. A target must occur exactly once in its field. Annotate meaningful fragments of split credentials separately. Whole preserved fields require equality and preserved spans require literal inclusion. Mark a diagnostic `required` when its loss must also fail the structural check.

The [scorer](evaluate.ts) checks literal values in raw output, decoded strings and detection metadata. It checks JSON shape, exact numeric tokens and MCP block types. Transformed values and reordering of otherwise indistinguishable blocks can escape these checks.
