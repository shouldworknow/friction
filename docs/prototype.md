# End-to-end prototype

This document describes the planned end-to-end prototype. See [Harbor](../examples/harbor/README.md) for the CLI prototype that runs today.

## Objective

Can Friction help a developer [discover a meaningful problem they were previously unaware of](product.md#success-criterion), make a change and determine whether the experience improved?

We’ll explore this question by investigating how AI agents plan a development cycle through an MCP server.

Our secondary objective is to validate the [technology stack](architecture.md#decisions) through a realistic end-to-end workflow.

## Scenario

An AI agent is asked to prepare a team’s next development cycle using a project management MCP server. Its Goal is to create a draft cycle and assign issues, leaving the plan ready for human review.

The agent knows the team’s priorities, capacity, existing commitments and unfinished work. It decides how to approach the task and which tools to use.

Several plans may be equally valid. Evaluate the result against objective constraints and use judgment to assess how well it reflects the team’s priorities and balances trade-offs.

## Investigation

Start with five Runs of the same Scenario, using the same agent configuration and isolated environments with identical starting conditions.

Observe which Actions are available to the agent, what it attempts, how the System responds and what actually happens. After each Run, ask the agent to reflect on its Experience before revealing the evaluation of its plan.

Analyze each Experience individually, then look across Runs for patterns and unexpected differences. Draw on the interaction history, the agent’s account and the resulting System state to identify friction, explain its consequences and recommend improvements where appropriate.

Evaluate the quality of the plan separately from the Experience of producing it. An agent can produce an excellent plan despite considerable friction.

## Product experience

Build a [polished web experience](experience.md) for starting Investigations, exploring Findings, inspecting Evidence and comparing Experiences.

Curate Findings based on their consequences, strength of Evidence and recurrence, without reducing them to a single score. Keep less prominent Findings available for exploration.

Let developers move naturally between recurring patterns and individual Experiences, down to the interactions that support a Finding.

Expose the same capabilities through Friction’s MCP server so coding agents can independently investigate Findings, retrieve supporting Evidence and evaluate changes.

## Comparison

The developer addresses a Finding and repeats the Investigation, using the original Investigation as the Baseline.

Keep the Scenario and agent configuration consistent. The agents remain unaware of the Change, while the subsequent analysis considers its intended effect.

Compare individual Experiences and recurring patterns across both Investigations. Explain what improved, what regressed and what trade-offs emerged, including consequences beyond the original Finding.

Make uncertainty explicit. Distinguish compelling Evidence from promising signs and acknowledge when the results are inconclusive.

## Technical scope

Build an evolutionary prototype following our [engineering principles](engineering.md) and [architecture](architecture.md). Retain what proves valuable and reconsider implementation decisions as we learn.

Exercise the full local [technology stack](architecture.md#decisions) through real model calls and MCP interactions. Include durable execution, persistence, observability and evaluations.

Defer hosted deployment, authentication providers, multi-tenancy and distribution packaging. Limit supporting functionality to what the Scenario requires.

## Experimental design

Use two independently implemented project management MCP servers to evaluate Friction.

**Controlled evaluation.** Start with [Harbor](../examples/harbor/README.md) and deliberately introduce problems to investigate. Use automated evaluations to assess detection of known issues, accuracy of Evidence references and support for Recommendations.

**Blind evaluation.** Have an independent coding agent build a second server from a realistic product brief, without deliberately introducing problems. Keep Friction’s detection logic, evaluation criteria and known problems from the controlled evaluation hidden from the agent. Freeze the initial version of Friction before investigating this server.

In both evaluations, keep the evaluation rubric separate from the agent’s Instructions. Exclude the System’s source code and internal logs from Friction’s analysis.

The blind evaluation is the decisive test of the product hypothesis.

## Success criteria

The prototype must demonstrate both product and technical success.

**Product success.** Friction discovers a meaningful problem the developer hadn’t anticipated during the blind evaluation. The Evidence motivates a Change, and the Comparison helps the developer determine whether the Experience improved.

**Technical success.** Developers and coding agents can complete the workflow through their respective interfaces. Investigations have reproducible starting conditions, survive interruptions and preserve Records from interrupted Runs. Every Finding can be traced back to its supporting Evidence.

**Exceptional success.** Friction uncovers something conventional testing or code review would likely have missed, changes how we think about designing software and makes us want to use it on another project.
