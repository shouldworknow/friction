---
name: debugging
description: Diagnose unexpected behavior, intermittent failures and performance regressions. Use to reproduce a symptom, test competing explanations and isolate its cause.
---

# Debugging

Establish what went wrong and what caused it. Separate observed facts from explanations that remain plausible.

## Establish a feedback loop

Understand the expected behavior and the observed failure. Reproduce the specific symptom under the original conditions before attempting a fix.

Invest in making reproduction fast, reliable and repeatable. Prefer an automated test that can protect against regression.

For intermittent failures, look for ways to increase the reproduction rate and isolate the conditions that trigger them.

When reproduction remains impractical, look for independent evidence of the failure mechanism in traces, logs or recorded state. If several causes still fit, explain what evidence would distinguish them.

## Investigate scientifically

- For each plausible cause, predict what you would observe and what would rule it out.
- Prioritize experiments that distinguish between competing explanations.
- Use instrumentation to expose relevant state and behavior. Keep secrets and personal data out of diagnostic output.
- Check the reliability of the investigation itself when results are surprising.
- Keep track of what has been ruled out and why.

When repeated attempts fail, revisit the assumptions they share.

## Establish the cause

Trace the failure to the earliest point where behavior diverges from expectations. Identify the rule involved and where responsibility belongs. Check whether the same mechanism could explain other failures.

Clean up your temporary instrumentation and experiments. Preserve diagnostic capabilities that will help future investigations.

Explain the evidence for the diagnosis, which alternatives you ruled out and what remains uncertain. When a fix is in scope, use the strongest available evidence to design a [regression test](../tdd/SKILL.md).
