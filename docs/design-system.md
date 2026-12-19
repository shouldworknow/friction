# Design system

The design system expresses Friction’s [experience principles](experience.md) in the web application. It gives developers and coding agents a shared visual language, so most features can be built from established components and patterns with little or no CSS.

## Design language

### Lead with what matters

Give the most prominence to Findings with the greatest consequences, the strongest Evidence and the widest recurrence. Keep less prominent Findings a step away for anyone who wants to explore. Let someone who arrives with a specific question go straight to it.

### Keep the environment calm

Let content carry the interface. Use neutral surfaces, generous space and one restrained accent. Reserve color for meaning: status, Improvements and Regressions, and the distinctions that affect what someone does next.

Remove anything that doesn’t help someone understand or act. When a screen has nothing worthwhile to say, keep it quiet.

### Be precise

Align related values on a common edge and use tabular numerals for anything compared. Show precision in the details: timestamps, durations, counts and units.

### Separate observation from interpretation

Present Records verbatim in monospace, faithful to what happened. Write Findings, Hypotheses and Recommendations in readable prose. A developer should always be able to tell what Friction observed from what it concluded.

### Keep Evidence within reach

Open Evidence in context, beside or within the Finding it supports. Preserve scroll position, selection and unfinished work when someone returns.

### Show strength and differences honestly

Convey the strength of Evidence and how widespread a Finding is without reducing them to a single score. Make inconclusive results look inconclusive. Show how a Change affected different Actors rather than only the overall result.

Pair every use of color with text, shape or an icon, so meaning never depends on color alone.

### Let density follow the level of detail

Use spacious, readable layouts for Findings and their explanations. Use compact layouts for timelines, interactions and comparisons across Runs. Keep the same concepts recognizable at every level, so zooming in and out feels continuous.

### Write clearly, with personality

Use plain language and the terms in the [glossary](glossary.md). Name actions by what they do and explain consequences where someone decides. Let personality come through in the writing, small interactions and moments of delight. Keep decoration out of the way of the work.

## Presenting the domain

Present domain concepts consistently across the web application.

**Records** appear in monospace with a quoted treatment. Each shows its origin and leads to the surrounding interactions.

**Observations** state plainly what happened and link to the Records that show it.

**Findings** stand on their own: what happened, why it matters and what might help. They cite the Evidence that supports them.

**Hypotheses** are marked as tentative and show the Evidence that would confirm or refute them.

**Recommendations** link to the Findings that motivate them.

**Comparisons** distinguish Improvements, Regressions and inconclusive differences with a label, shape and color, and show how each affected different Actors.

**Actors** show whether they are a person or an AI agent, with the agent configuration where it matters.

## Visual foundations

### Color

Define primitive color scales in OKLCH so steps are perceptually consistent. Give each step a fixed role: backgrounds, borders, solid fills, then text. Define dark scales independently rather than reversing light ones.

Build semantic roles on top of the scales: canvas, surfaces, text, borders, accent, status, Improvements and Regressions, and data visualization. Components and features use semantic roles only.

Design and verify light and dark themes together. Follow the system setting and let developers override it.

Provide a categorical palette, applied in a fixed order, to distinguish Runs and Actors, and a diverging palette for Comparisons. Add other palettes when visualizations need them.

### Typography

Use a sans-serif and a monospace designed to work together. Name text styles by role and size. Provide three roles:

- **Interface** for labels, controls and compact information.
- **Reading** for Findings, explanations and other prose.
- **Record** for verbatim Records, identifiers and code.

Use weight and size for hierarchy. Give interface styles monospace counterparts for identifiers and values.

### Space, size and density

Use a 4px spacing scale. Size controls consistently and meet the WCAG 2.2 target size minimum, including in compact layouts. Keep a comfortable reading measure for prose.

### Surfaces

Define a small set of named materials, each combining fill, border, radius and shadow: the page, a panel, a raised menu or popover, and a modal. Components choose a material rather than composing these values.

Avoid nesting surfaces. Separate content within a surface with space and borders, and set Records apart with the quoted treatment.

### Motion

Use motion to show where something came from and where it went. Prefer short, quiet transitions and reserve more expressive motion for rare moments. Keep animations interruptible and respect reduced-motion preferences.

## Structure

### Tokens

Organize tokens in three tiers:

1. **Primitives** define the available values, such as color scales, the spacing scale and type sizes.
2. **Semantic tokens** assign meaning to primitives, varying by theme.
3. **Component values** stay in each component’s recipe, beside the component.

Describe the purpose of every semantic token where it is defined.

### Layers

The design system is a [foundation package](development-environment.md#workspace-organization) with three layers. Place each piece by what would make it change.

- **Tokens and themes** define shared values, text styles and document defaults.
- **Components** are building blocks built on Base UI. Each owns its presentation, states, keyboard and pointer behavior, and accessibility.
- **Patterns** are recurring interactions and presentations, including how Friction presents Findings, Evidence and Comparisons.

Patterns accept presentation props rather than domain types, so the design system never depends on a capability. Capabilities map their domain data onto patterns and compose them into features. A composition used by a single capability stays with it.

### Feature code

Public components accept no `className` or `style`. Features arrange content with layout components and choose from each component’s supported variations. Write feature styles only for arrangements the layout components can’t express. When several features need a new presentation, add it to the design system.

## Safeguards

Extend the [quality safeguards](development-environment.md#quality-safeguards) with checks specific to the design system:

- Restrict styles to tokens with Panda’s strict token and property value checks. Reject raw CSS variables, which [escape those checks](technical-findings.md#web-application).
- Disallow style props in feature code and limit feature styles to layout properties.
- Prevent the design system from importing capabilities.
- Check that every public export honors the component contract.
- Check that every semantic token is defined in both themes.
- Check the contrast of declared text and background pairs in both themes against WCAG 2.2 AA.
- Check stories for accessibility, interactions and visual regressions in both themes.

## Documentation

Use Storybook as the reference for the design system. Explain when to choose a component or pattern and show its states with realistic synthetic data. Make the guidance readable as text so coding agents can consult it.

Mark components whose interface or appearance is still settling as drafts.

## Open decisions

- **Typefaces.** Choose a sans-serif and monospace pair through visual exploration.

[Product vision](product.md) · [Strategy](strategy.md) · [Experience principles](experience.md) · [Engineering principles](engineering.md) · [Technology stack](technology-stack.md) · [Development environment](development-environment.md)
