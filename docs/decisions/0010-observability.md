# 10. Observe with OpenObserve locally and PostHog when hosted

**Status:** Accepted, 2026-12-19

## Context

A completed Investigation can still have gone wrong. In a trial, all 384 synthetic Investigations completed, yet 44 had regressions. Agents using Aspire and OpenObserve each found all 44. Error logs alone missed policy denials and recovered failures. Aspire started faster for single traces. OpenObserve could aggregate in SQL, which cut four responses from about 1.3 MB to 4.4 KB. PostHog, Langfuse and Phoenix were tried only against local receivers.

## Decision

Instrument Friction with OpenTelemetry, without credentials or raw Records. Log to the terminal by default and offer OpenObserve on demand. Prefer PostHog for hosted observability and experiment tracking.

## Consequences

- Agents can answer recurring questions without fetching broad data. Open-ended diagnosis still does.
- Business outcomes must be recorded, not only errors.
- Compare similar workloads. Mean planning time rose from 17.64 to 32.07 ms when large inputs tripled their share, and was 17.58 ms with the original mix.
- Evaluation results and CI decisions can't depend on PostHog. Its hosted delivery and retries are unverified, as are slow telemetry receivers.
