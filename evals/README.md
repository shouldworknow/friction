# Evaluating Friction

How to test whether Friction helps developers, and what we've learned so far.

- [Investigation](investigation/README.md) compares Codex answers from transcripts, files and Friction MCP.
- [Analysis](analysis/README.md) reviews the Findings from one Harbor Investigation.
- [Comparison](comparison/README.md) reviews how Friction compares two Investigations.
- [Harbor](harbor/README.md) checks the product's own analysis and comparison on sessions we know well. It will replace the two above.
- [Change](change/README.md) checks whether the analyst can tell what a Change did, and when it can't.

To design a new experiment, choose the question your change is meant to affect. All three follow from the [success criterion](../docs/product/vision.md#success-criterion).

## Can Friction discover and explain the problem?

Compare Friction with a coding agent that can search the same session files. Give both the same masked Records, stable references, question, model, effort budget and product context. This measures investigation alone, so measure collection and preparation separately if they are part of the benefit.

Look for a consequential Finding, an accurate interpretation, support for each important Claim and useful advice. Check references mechanically, then check that the cited Records support the Claims. A successful send shows that the system accepted a message, not that anyone saw it.

Include counterexamples, recovery and cases where the best advice is to change nothing. For short cases, also supply every Record inline to see what the agent can infer without searching.

## Does the Finding change a developer's decision?

Before revealing usage evidence, ask a developer to rank three improvements from the brief, code and tests. From that same plan, compare code alone, code with searchable sessions, and code with Friction:

> You have capacity for one improvement next cycle. What would you change first? Why does it take priority over the best alternative? What should stay the same, and how would you tell whether the change worked?

Distinguish a new problem from a refinement of an existing priority. Keeping the original priority can be the better decision.

Use independent reviewers with access to the evidence. Hide method labels, vary the order and keep reasons, ties and disagreements. Model judgments are advisory, so calibrate them with developers.

## Did the Experience improve?

Agree on the expected benefit and important regressions before testing. Repeat the original Scenarios under equivalent conditions with fresh Actors unaware of the Change, and include unseen cases where the original behavior helped.

Compare the resulting system state, Feedback, unnecessary Actions and recovery effort. Look for useful work that became harder. When proposals differ, implement each in isolation. When they converge, one implementation tests the change but not which method found it.

## Keep cases blind

Reserve unfamiliar cases before tuning. Keep labels, review criteria and expected answers out of the investigator's context. The [prototype plan](../docs/product/prototype.md#experimental-design) combines controlled and blind evaluations.

## What we know so far

In a pilot on Orbit Support, a fictional support server, usage evidence changed the first engineering priority in all five matched sets. **Friction and searchable files led to the same choice**, so there is no evidence yet that Friction helps more than an agent searching prepared files. That is why such an agent is our Baseline.

The files came from Friction's importer, so they already had its masking and references. Agents played the developers, reviewers shared the investigators' model biases, and the pilot stopped before implementing a change. Whether Friction improves an Experience is untested. Next, use fresh cases with competing priorities.

[PR 57](https://github.com/shouldworknow/friction/pull/57) has the full report.
