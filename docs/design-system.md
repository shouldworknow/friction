# Design system

The visual language of Friction's web application, for anyone designing or building its interface. It puts the [experience principles](experience.md) into practice.

Each component's page in Storybook says when to use it. To change the design system itself, see its [README](../foundations/design-system/README.md).

## Principles

- **Lead with what matters.** Give the most prominence to findings with the greatest consequences, the strongest evidence and the widest recurrence. Keep the rest a step away.
- **Stay calm.** Let content carry the interface, with neutral surfaces, generous space and quiet actions. Interrupt only when something a person just did fails. Other failures wait in a toast.
- **Be precise.** Align values people compare and use tabular numerals. Show timestamps, durations, counts and units.
- **Separate observation from interpretation.** Show records verbatim. A developer should always be able to tell what Friction observed from what it concluded.
- **Keep evidence within reach.** Open it beside or within the finding it supports. Keep scroll position, selection and unfinished work when someone returns.
- **Show strength honestly.** Say how strong and how widespread the evidence is without a single score. Make inconclusive results look inconclusive.
- **Match density to detail.** Use space for findings and explanations, and compact layouts for timelines and comparisons.

## Presenting the domain

- **Records** are monospace and quoted, and show where they came from. Mark anything a summary leaves out.
- **Observations** state plainly what happened, without the accent, and cite their records.
- **Findings** say what happened, why it matters and what might help, and cite their evidence. The spark marks them.
- **Hypotheses** look tentative and show what would confirm or refute them.
- **Recommendations** are marked as Friction's and link to the findings behind them.
- **Comparisons** tell improvements, regressions and inconclusive differences apart by label, shape and color. Show how each actor was affected, not only the overall result.
- **Actors** show whether they are a person or an AI agent.

## Color

Each color has one meaning. Always pair it with text, shape or an icon.

| Color    | Meaning                                                               |
| -------- | --------------------------------------------------------------------- |
| Neutral  | Everything by default, including selection and the current item       |
| Mulberry | Friction's interpretation, and the primary action of a dialog or form |
| Hot pink | The spark that marks a finding, and nothing else                      |
| Slate    | Links and keyboard focus                                              |
| Red      | Errors a person can fix, and actions that can't be undone             |
| Amber    | What needs attention, such as an interrupted run                      |
| Green    | Success                                                               |

Identify runs by number, not color.

## Layout

Frame every screen the same way: a sidebar of views, a header saying where the page sits, the content, and a pane beside it for evidence. Design for a typical laptop and keep narrower screens usable.

Keep surfaces flat and don't nest them. Separate content with space first, then quiet lines. Only popovers, dialogs and raised controls have shadows.

## Writing

- Use plain language and [glossary](glossary.md) terms, in lower case within the interface, as in "3 runs".
- Use sentence case for labels and headings.
- Name actions by what they do, and explain consequences where someone decides.
- Join the parts of a line with words or space, never a middle dot.
- Cite evidence briefly in parentheses, such as (R2 S14) for step 14 of run 2.

## Keyboard and motion

Make every action reachable from the keyboard and the command palette. Follow the patterns people already know, and show a shortcut beside its action. Keep single keys to what has focus.

Use short transitions to show where something came from. With reduced motion, everything changes at once.

## Drawings

The mole stands for an actor digging towards its goal. Use a scene only where a whole view has nothing to show, and only to explain why. Keep the mole out of everything else.
