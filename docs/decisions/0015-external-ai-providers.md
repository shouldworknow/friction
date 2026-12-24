# 15. Work without external AI providers later

**Status:** Accepted, 2026-12-24

## Context

Someone investigating a confidential application may not be able to send its data to an outside AI company. They could still use Friction with a model they run themselves, or with no model at all. But Friction does little today without external providers, and its other parts need to work first.

## Decision

Rely on external AI providers for now. Later, let people use models they or their organization run, and collect Records, explore Evidence and investigate by hand with no model.

## Consequences

- Features may need an external model today. This decision isn't a reason to hold one back.
- Keeping [model calls](0002-effect-ai-models.md) separate from the rest of Friction will make the later work easier.
- Until then, Friction doesn't suit data that can't leave someone's machine, except where a feature makes no model calls.
