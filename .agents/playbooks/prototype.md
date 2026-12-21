# Prototype

Resolve uncertainty through experimentation. Build the smallest thing that can meaningfully inform a decision.

Use this playbook when a question is better answered by trying something than by reasoning about it further.

## Frame the experiment

Name the decision and the question the experiment should answer. Decide what evidence would change your recommendation and when to stop.

Choose comparison criteria up front. Identify which conditions must be realistic and which can be simplified.

Treat prototypes as disposable by default. Explicitly agree on an evolutionary approach before starting when the implementation is intended to become part of the product.

## Experiment

Optimize for speed of learning. Keep the experiment isolated, easy to run and easy to inspect.

Explore materially different approaches when the decision warrants it. Consider independent implementations to reduce bias and expose different trade-offs.

Avoid investing in abstractions, infrastructure or polish that contribute little to the experiment.

## Assess the results

Use [evaluations](../skills/evaluations/SKILL.md) and [verification](../skills/verification/SKILL.md) to establish what the experiment demonstrates.

Compare approaches against the same criteria. [Investigate](investigate.md) surprising results. Before attributing a limitation to an approach, check whether a shortcut or the experimental setup caused it.

Stop when the evidence supports a decision or repeating the experiment would teach little. Recommend what to do about the original goal, or explain why the result remains inconclusive and what would resolve it.

Before proposing another experiment, identify the unresolved decision and how different results would affect it. If the next question serves a different goal, keep it separate and return to the original work.

## Preserve the learning

Capture meaningful conclusions, supporting evidence and trade-offs where they will inform future decisions.

Clean up experimental code and artifacts once they have served their purpose. Retain experiments when their continued reproducibility provides clear value.

Reassess any implementation intended for production against the project's engineering principles.
