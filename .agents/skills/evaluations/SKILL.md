---
name: evaluations
description: Design, run and interpret evaluations of Friction or its coding agents. Use when defining quality criteria, establishing baselines, comparing approaches or investigating changes in quality.
---

# Evaluations

Use evaluations to guide development and establish whether quality improved.

## Define quality

Start with the outcome that matters. Identify what good behavior looks like, what could go wrong and which trade-offs matter.

Ground evaluation criteria in concrete examples, real experiences and observed failures. Include challenging cases and examples where multiple outcomes are acceptable.

Keep criteria independent of the implementation. To test whether improvements generalize, set aside cases before tuning begins.

## Develop against a baseline

When improving existing behavior, establish a baseline before making changes. Capture examples that demonstrate the shortcomings of the current approach.

For exploratory work, use experiments to develop an understanding of quality and refine the evaluation criteria as you learn.

## Choose how to evaluate

- Use deterministic checks for criteria that can be expressed reliably.
- Use model-based evaluation for qualitative assessments. Provide explicit criteria and examples, and require judgments to be supported by evidence.
- Use human judgment to establish and refine what good means. Calibrate automated evaluations against it.

Keep the rubric separate from the agent’s instructions. In blind evaluations, check that examples, expected answers and traces reserved for scoring cannot leak through the agent’s context or tools.

## Interpret results

Compare approaches under equivalent conditions. Repeat trials when variability or the consequences of a decision warrant it.

Examine individual cases alongside aggregate results. Investigate unexpected outcomes, meaningful regressions and disagreements between evaluators.

Preserve distinct dimensions of quality. Acknowledge trade-offs and inconclusive results. Match the strength of claims to the available evidence.

## Improve the evaluations

Look for blind spots, misleading metrics and behavior that satisfies the criteria without achieving the intended outcome.

Turn meaningful discoveries into evaluation cases. Once a case informs development, use a fresh one for blind evaluation.

Preserve enough context to reproduce comparisons and revisit judgments. Redact sensitive details before saving or sharing artifacts.
