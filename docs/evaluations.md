# Evaluating Friction

The [product success criterion](product.md#success-criterion) connects discovering an overlooked problem, changing software and demonstrating a better Experience. Choose an Evaluation that answers the question behind the proposed change to Friction.

| Question      | What to compare                                                                       | What counts as evidence                                                                                              |
| ------------- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Investigation | Answers to the same developer question using the same Records                         | A consequential Finding, accurate interpretation, support for each important Claim and useful advice                 |
| Decision      | The change developers choose given the same initial priorities and engineering budget | A newly recognized problem, a justified priority, a feasible intervention and a test that could disprove its benefit |
| Improvement   | Experiences before and after the chosen Change                                        | Better Outcomes or less unnecessary work, alongside any Regressions or lost safeguards                               |

## Can an investigator discover and explain the problem?

Use a coding agent with searchable session files as the Baseline when testing the value of investigating through Friction. Give both sides the same masked Records and stable references. Keep the question, model, effort budget and available product context equivalent. This isolates the value of investigation after preparing the evidence. Measure collection and preparation separately if they are part of the proposed benefit.

For short cases, also supply all Records inline to check what the agent can infer without searching. Compare MCP alone with MCP plus the Investigation skill to examine the contribution of the instructions. Record elapsed time and tool use separately. A shell command can summarize every session in one step.

Check references mechanically, then examine whether the cited Records support the Claims. A successful send can establish that the system accepted a message. The recipient may never have seen it. Include counterexamples, corrections, recovery and cases where preserving existing behavior is the best advice.

## Does the Finding change a developer’s decision?

Before revealing usage evidence, ask a developer to rank three improvements based on the product brief, code and tests. Record the expected effect of each and what remains uncertain.

Start independent decisions from the same written plan. Compare code alone, code with searchable sessions and code with Friction. Ask each developer:

> You have capacity for one improvement next cycle. What would you change first? Why does it take priority over the best alternative? What should stay the same, and how would you tell whether the change worked?

Let developers inspect evidence and revise their plans. Distinguish a new problem from a refinement of an existing priority. A developer can make a better decision by retaining the original priority, avoiding an unnecessary change or identifying a missing fact. A written plan only captures what the developer chose to mention.

Use independent reviewers with access to the evidence. Hide method labels, vary presentation order and retain reasons, ties and disagreements. Keep prioritization, understanding, feasibility, restraint, verification and effort separate. Model judgments are advisory. Ask developers to calibrate them, particularly when the decision depends on intent, severity or acceptable trade-offs.

## Did the Experience improve?

When proposals differ materially, implement each in isolation with comparable resources. Agree on the expected benefit and important regressions before testing. Repeat the original Scenarios under equivalent conditions with fresh Actors unaware of the Change. Include previously unseen cases where the original behavior helped. Compare resulting system state, Feedback, unnecessary Actions and recovery effort. Look for useful work that became harder even if the primary task became easier.

If approaches converge on the same change, one implementation can test its effect. That result alone cannot distinguish which investigation method helped more. See the [Orbit pilot](orbit-pilot.md) for a case where the comparison stopped at the decision stage.

Keep known cases for regression checks. Reserve unfamiliar cases before tuning and keep labels, review criteria and expected answers outside the investigator’s context. The [prototype plan](prototype.md#experimental-design) explains how controlled and blind evaluations complement each other.
