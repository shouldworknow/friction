# Design system

The design system expresses Friction’s [experience principles](experience.md) in its interface. It gives developers and coding agents a shared visual language, so features can be built from established components and patterns without writing CSS.

## Design language

### Keep the environment calm

Let content carry the interface. Use neutral surfaces, generous space and one restrained accent. Reserve color for meaning: status, change and the distinctions that affect what someone does next.

Remove anything that doesn’t help someone understand or act. When a screen has nothing to report, keep it quiet.

### Be precise

Align related values on a common edge and use tabular numerals for anything compared. Use exact language and consistent terms from the [glossary](glossary.md). Show precision in the details: timestamps, durations, counts and units.

### Give evidence its own voice

Present verbatim Evidence, such as tool calls, responses and transcripts, in monospace on a quoted surface. Keep it faithful to what the Actor saw. Write Findings, Hypotheses and Recommendations in readable prose.

A developer should always be able to tell what Friction observed from what it concluded.

### Show strength and change honestly

Convey the strength of Evidence and how widespread a Finding is without reducing them to a single score. Make inconclusive results look inconclusive.

Pair every use of color with text, shape or an icon. Present Improvements and Regressions so they remain distinguishable without color.

### Let density follow the level of detail

Use spacious, readable layouts for Findings and their explanations. Use compact layouts for timelines, interactions and comparisons across Runs. Keep the same concepts recognizable at every level, so moving between them feels continuous.

### Express personality through details

Let personality come through in writing, small interactions and moments of delight. Keep decoration out of the way of the work.

## Presenting the domain

Use consistent treatments for domain concepts across the product.

| Concept        | Treatment                                                                                          |
| -------------- | -------------------------------------------------------------------------------------------------- |
| Evidence       | Monospace on a quoted surface, with its origin and a route to the full record.                     |
| Observation    | A plain statement of what happened, linked to its Evidence.                                         |
| Finding        | Prose that stands on its own: what happened, why it matters and what might help.                    |
| Hypothesis     | Marked as tentative, with the Evidence that would confirm or refute it.                             |
| Recommendation | A suggested course of action, linked to the Findings that motivate it.                              |
| Comparison     | Improvements, Regressions and inconclusive differences, each with a distinct label, shape and color. |
| Actor          | Humans and AI agents identified consistently, without implying a judgment about either.             |

## Foundations

### Color

Define primitive color scales in OKLCH so steps are perceptually consistent. Give each step a fixed role: backgrounds, borders, solid fills, then text. Define dark scales independently rather than reversing light ones.

Build semantic roles on top of the scales: canvas, surfaces, text, borders, accent, status, change and data visualization. Components and features use semantic roles only.

Design and verify light and dark themes together. Follow the system setting and let developers override it.

Provide categorical, sequential and diverging palettes for data visualization. Apply categorical colors in a fixed order.

### Typography

Use a sans-serif and monospace pair from one family. Name text styles by role and size. Provide three roles:

- **Interface** for labels, controls and compact information.
- **Reading** for Findings, explanations and other prose.
- **Evidence** for verbatim records, identifiers and code.

Use weight and size for hierarchy. Each interface style has a monospace counterpart.

### Space, size and density

Use a 4px spacing scale. Size controls consistently and keep touch targets usable in compact layouts. Keep a comfortable reading measure for prose.

### Surfaces

Define a small set of named materials, each combining fill, border, radius and shadow: the page, a panel, a raised menu or popover, and a modal. Components choose a material rather than composing these values. Avoid nesting surfaces. Separate content within a surface with space and borders.

### Motion

Use motion to show where something came from and where it went. Prefer short, quiet transitions and reserve more expressive motion for rare moments. Keep animations interruptible and respect reduced-motion preferences.

## Structure

### Tokens

Organize tokens in three tiers:

1. **Primitives** define the available values, such as color scales, the spacing scale and type sizes.
2. **Semantic tokens** assign meaning to primitives, varying by theme.
3. **Component values** stay in each component’s recipe, beside the component.

Describe every semantic token. Generate token documentation from these descriptions.

### Components and patterns

Organize the design system into foundations, components and patterns. Place each piece by what would make it change.

- **Foundations** own tokens, themes, text styles and document defaults.
- **Components** are building blocks with bounded presentation and interaction contracts, built on Base UI.
- **Patterns** are recurring interactions and presentations, including how Friction presents Findings, Evidence and Comparisons.

Patterns accept presentation props rather than domain types, so the design system never depends on a capability. Capabilities map their domain data onto patterns and compose them into features. A composition used by a single capability stays with it.

### Feature code

Public components own their appearance, states and accessibility. They accept no `className` or `style`. Features arrange content with layout components and choose from each component’s supported variations. Write feature styles only for arrangements the layout components can’t express. When several features need a new presentation, add it to the design system.

## Safeguards

Enforce the design system through types and automated checks:

- Restrict styles to tokens with Panda’s strict token and property value checks.
- Disallow style props in feature code and limit feature styles to layout. Reject raw CSS variables, which escape Panda’s checks.
- Check that every export honors the public component contract.
- Check that every semantic token is defined in every theme.
- Check the contrast of declared text and background pairs in every theme, requiring WCAG 2.2 AA.
- Run accessibility, interaction and visual regression checks on every story in both themes.

Test safeguards with examples that should pass and others that should fail.

## Documentation

Use Storybook as the reference for the design system. Explain when to choose a component or pattern, show its states with realistic synthetic data and test them. Make the guidance readable as text so coding agents can consult it.

Label each component’s maturity as draft, preview or stable. A stable component uses tokens only, covers every interaction state, passes automated accessibility checks and has been checked with a keyboard and screen reader.

## Open decisions

- **Typefaces.** Choose a sans-serif and monospace pair through visual exploration.

[Experience principles](experience.md) · [Technology stack](technology-stack.md) · [Engineering principles](engineering.md)
