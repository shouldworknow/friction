# 1. Build the backend with Effect

**Status:** Accepted, 2026-12-19

## Context

Coding agents write most of Friction, so we want the compiler to catch failures they forget to handle. We built the same Run logic with Effect and with conventional TypeScript and Zod. Both passed every check at nearly the same speed with PostgreSQL. When a helper gained a new kind of failure, only Effect's version made the compiler flag the caller.

## Decision

Build the backend in TypeScript on Node.js with Effect, and use Effect Schema for contracts and validation. Prefer Effect's own libraries unless a specialized one has a clear advantage. Keep domain logic pure, and Temporal Workflows and frontend code idiomatic TypeScript.

## Consequences

- Dependencies, expected failures and resource lifetimes are explicit.
- Effect still accepts arbitrary throws, so rejected promises must be classified where Friction meets another library.
- A timed-out tool can still change the System. Cancel it, wait for it to settle and discard late Feedback. One that never settles can hold cleanup open.
