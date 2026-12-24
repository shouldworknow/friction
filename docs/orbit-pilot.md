# What changed the priority in Orbit Support?

**Usage evidence changed the first engineering priority in every matched set. Friction and searchable files led to the same choice.** This pilot is why the [evaluation strategy](evaluations.md) includes a coding agent with searchable sessions as a Baseline.

Orbit Support was a fictional customer support MCP server built independently from a product brief. Agents attempted each of eight support assignments five times from reset state. Three experiments reused the resulting 40 Runs and 1,030 masked Records. Separate Codex sessions using the same model investigated and reviewed the evidence. Two reviewers assessed each set of anonymized answers in opposite orders.

## Did easier retrieval improve the Findings?

When investigators saw five Runs of one Scenario at a time, both reviews rated evidence support strong for five of eight answers with all Records inline, three with MCP and the skill, and two with an experimental instruction to retrieve Actions and Feedback together. The latter increased the number of interactions retrieved together on one page from 78 to 251 of 455. The stronger retrieval result did not carry over to support for Claims.

## What stood out without Scenario labels?

Investigators saw the whole collection and chose one improvement. Five of five using Friction and four of five using files prioritized payment retries. One file-based investigator prioritized a misleading empty queue that all five agents eventually recovered from. Both reviews rated support strong for three of five answers in each condition.

All nine payment answers cited the three charge receipts. The receipts identified the invoice and result but omitted the amount. Later billing checks independently confirmed the amount. Four Friction investigators retrieved those details. None of the nine answers cited those checks.

## Would a developer choose a different change?

Five coding agents independently ranked three priorities from the brief, code, documentation and tests. All put separating simulation tools from normal support work first. A support agent could supply a message attributed to the customer, then rely on it as evidence of consent. None of the 455 recorded Actions used those simulation tools.

For each written plan, three fresh agents independently chose one change for the next cycle.

| Evidence available alongside the plan    | Separate simulation tools | Enforce payment authorization |
| ---------------------------------------- | ------------------------: | ----------------------------: |
| Product checkout alone                   |                         5 |                             0 |
| Checkout and searchable session files    |                         0 |                             5 |
| Checkout and Friction MCP with the skill |                         0 |                             5 |

A customer had requested one payment retry “today.” By the next UTC date, three Runs recorded a simulated $1,440 charge and two held it pending fresh confirmation. The customer’s intended cutoff was uncertain. Separating simulation tools would still allow agents to interpret the same genuine message differently.

Both reviewers preferred each usage-informed decision to the corresponding code-only decision in all five sets. Comparing Friction with files yielded eight ties, one preference for each approach and no set with two votes for either. Both decisive reviews favored the proposal that directly tested the expiry boundary. A replay could appear successful simply because the agent chose to abstain.

The reviewers found a shared implementation gap. The payment proposals depended on trusted one-use permission. How would Orbit derive that permission from customer prose while preserving valid retries? The simulation proposals were more concrete to implement.

## Limits

The files came from Friction’s importer and already benefited from masking, paired Actions and Feedback, and stable references. Reviewers saw all the sessions when judging priorities, including evidence unavailable to code-only agents.

The decision pilot stopped before implementation. It leaves the effect on customer and agent Experiences untested. The agents worked from written plans and simulated a developer’s role. Reviewers could infer access to usage evidence from citations and shared the investigators’ model biases. Repeated assignments made the sessions easy to group. The five plans shared a first priority, so they offer little evidence about developers with different starting assumptions.

Use fresh cases with competing priorities to test generalization. Keep the ability to search prepared files as a comparison whenever Friction and a coding agent can inspect the same evidence.
