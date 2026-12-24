# 2. Call models through Effect AI

**Status:** Accepted, 2026-12-19

## Context

Friction needs its own agent loop across model providers. Effect AI and Vercel AI SDK both passed 25 simulated OpenAI and Anthropic cases. Vercel needed less adapter code. Effect gave the same typed failures for every provider. Live checks covered only successful Anthropic calls.

## Decision

Own the agent loop and use Effect AI for model calls.

## Consequences

- Failures look the same for every provider, at the cost of more adapter code.
- Proposed Actions need validation before they run. Truncated streams, token limits and unexpected retries need tests.
- Adapters send different schema strictness and caching settings for the same tool. Keep the actual request linked to its response and to what the Actor saw.
