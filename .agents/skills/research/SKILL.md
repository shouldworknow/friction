---
name: research
description: Gather and assess external evidence when checking dependency behavior, comparing technologies, exploring established practices or studying how other projects solve similar problems.
---

# Research

Gather and assess external knowledge to inform decisions, resolve uncertainty and develop a deeper understanding of the technologies and ideas we work with.

## Establish the question

Identify what you need to understand, what you already know and how the answer will influence the work.

Consider relevant prior research, experiments and decisions before starting.

## Find authoritative sources

Prefer primary sources, including official documentation, specifications, source code, tests, research papers and firsthand accounts.

Use secondary sources to discover ideas, alternative perspectives and practical experiences. Trace consequential claims back to their original sources.

Look for established practices and examples from projects facing similar constraints.

## Understand dependencies

Identify the version resolved by the package you're working on. Inspect its installed types, bundled documentation and source code.

When you need upstream source, tests or examples, prefer `vp exec opensrc path <package>@<version>`. If unavailable, inspect the corresponding upstream release directly.

Check the version you actually retrieved and whether the findings apply to our configuration. Distinguish documented guarantees from implementation details.

## Assess the evidence

Look for contradictory evidence, limitations and assumptions that might affect applicability.

Investigate disagreements between sources. Use experiments to verify consequential assumptions when practical.

Consider how differences in context, scale and constraints affect conclusions drawn from other projects.

## Communicate and preserve findings

Synthesize the findings and explain their implications for Friction. Distinguish established facts from interpretations and recommendations.

Cite sources close to the claims they support. Make uncertainty explicit.

Preserve findings that will inform future decisions in the relevant documentation.
