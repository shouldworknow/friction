# Investigate

Develop an evidence-backed understanding of a question, problem or existing behavior.

Use this playbook when the requested outcome is understanding, diagnosis or a recommendation.

## Establish the question

Understand what prompted the investigation and which decision the answer will inform.

Start with existing evidence, documentation and prior decisions. Use [grill](../skills/grill/SKILL.md) when ambiguity would materially change the investigation.

## Explore

Trace the relevant behavior through the system. Examine the implementation, tests, history and runtime evidence as appropriate.

Run the software, add temporary instrumentation or conduct focused experiments as needed. Isolate experiments so they cannot affect shared data or disrupt other users.

- Use [research](../skills/research/SKILL.md) when the answer depends on external documentation, specifications or dependency behavior.
- Use [debugging](../skills/debugging/SKILL.md) when investigating unexpected behavior.
- Use [domain-modeling](../skills/domain-modeling/SKILL.md) when the underlying concepts or rules are unclear.
- Consider a [prototype](prototype.md) when answering the question requires exploring alternative implementations.

Pursue independent lines of investigation in parallel when doing so would improve confidence or reduce the time required.

## Establish confidence

Challenge the emerging explanation. Look for contradictory evidence, alternative explanations and assumptions that remain untested.

Use [verification](../skills/verification/SKILL.md) to substantiate consequential claims. Reuse earlier checks when their inputs and conditions still apply.

Stop when the evidence answers the question or further checks are unlikely to resolve the remaining uncertainty.

## Communicate the outcome

Lead with the answer. Distinguish what you observed, what you infer from it and which explanations remain plausible.

If the investigation is inconclusive, explain what remains unknown and what evidence could settle it. Recommend a course of action when appropriate.

Remove your temporary changes. Leave the implementation unchanged unless the task also calls for a change.
