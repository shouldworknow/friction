# OpenTelemetry, OpenObserve and PostHog

**Not built.** [Evaluations](../evaluations.md) run on Vitest and save their results locally.

## Agreed design

- Instrument Friction with OpenTelemetry. Keep credentials and raw Records out of it.
- Log to the terminal by default and offer OpenObserve on demand for local use.
- Use PostHog for hosted observability and experiment tracking. Evaluation results and CI decisions must not depend on it.

## Why

- All 384 synthetic Investigations completed, yet 44 had regressions. Agents using Aspire and OpenObserve each found all 44. Error logs alone missed policy denials and recovered failures, so record business outcomes too.
- Aspire started faster for single traces. OpenObserve could aggregate in SQL, which cut four responses from about 1.3 MB to 4.4 KB. Both agents still fetched broad data in open-ended diagnosis.
- PostHog's SDK batched trials and kept failure reasons, but only against a local receiver. Check hosted delivery and retries before relying on it.
- A refused telemetry connection didn't affect Investigations. Slow receivers are untested.

## Consequences

- Compare similar workloads. Mean planning time rose from 17.64 to 32.07 ms when the share of large inputs tripled. With the original mix it was 17.58 ms.
- Keep a failed evaluator distinct from a failed or inconclusive result.
