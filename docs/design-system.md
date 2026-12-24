# Design system

The design system expresses Friction’s [experience principles](experience.md) in the web application. It gives developers and coding agents a shared visual language, so most features can be built from established components and patterns with little or no CSS.

## Design language

### Lead with what matters

Give the most prominence to findings with the greatest consequences, the strongest evidence and the widest recurrence. Keep less prominent findings a step away for anyone who wants to explore. Let someone who arrives with a specific question go straight to it.

### Keep the environment calm

Let content carry the interface. Use neutral surfaces, generous space and one accent, used sparingly. Reserve other colors for meaning, such as status, improvements and regressions. Keep actions quiet: a view offers secondary actions, and a filled primary action completes a dialog or form. When a screen has nothing worthwhile to say, keep it quiet. Interrupt, including through assistive technologies, only when what a person just did fails, such as a copy; let what fails elsewhere or later, such as a run that couldn’t start, wait its turn in a toast.

### Be precise

Align related values on a common edge and use tabular numerals for anything compared. Show precision in the details: timestamps, durations, counts and units.

### Separate observation from interpretation

Present records verbatim, set apart from Friction’s own writing. Mark Friction’s interpretation, including its hypotheses and what might help, with the accent. A developer should always be able to tell what Friction observed from what it concluded.

### Keep evidence within reach

Open evidence in context, beside or within the finding it supports. Preserve scroll position, selection and unfinished work when someone returns.

Frame every screen the same way: a sidebar of the workspace’s views, a header saying where the page sits with its actions, and the content, with supporting material such as evidence in a pane beside it. A place within a view, such as an investigation, opens as a page rather than being switched to. Design for desktop screens, keeping evidence beside a finding on a typical laptop. Keep narrower screens usable, with the views a click away, rather than optimizing for them.

### Show strength and differences honestly

Convey the strength of evidence and how widespread a finding is without reducing them to a single score. Make inconclusive results look inconclusive. Show how a change affected different actors, not only the overall result.

Pair every use of color with text, shape or an icon.

### Let density follow the level of detail

Use spacious layouts for findings and their explanations and compact layouts for timelines, interactions and comparisons across runs. Keep concepts recognizable at every level, so zooming in and out feels continuous.

### Write clearly, with personality

Use plain language and the terms in the [glossary](glossary.md), in lower case like any other word in the interface and its documentation, as in “Delete this investigation?” or “3 runs”. Write labels and headings in sentence case, keeping capitals for names and the start of a sentence. Name actions by what they do and explain consequences where someone decides. Say how the parts of a line relate in words, such as “Finished in 18 steps”, or set them apart with space, rather than with a middle dot, which turns a line into fragments. Cite evidence briefly in parentheses, as in writing, such as (R2 S14) for step 14 of run 2. Let personality come through in the writing, small interactions, the mole and moments of delight. Give every drawing a job, such as explaining what a view is for or why it’s empty, so it never competes with the work.

## Presenting the domain

**Records** appear in monospace with a quoted treatment, and show where they came from. A step's summary is Friction's shortening, with what it leaves out marked; its records stay verbatim.

**Observations** state plainly what happened, without the accent, in a compact list of interface text rather than reading, and cite the records that show it.

**Findings** stand on their own: what happened, why it matters and what might help. They cite their supporting evidence. Mark them with the spark, as [Color](#color) says.

**Hypotheses** are marked as tentative and show the evidence that would confirm or refute them.

**Recommendations** are marked as Friction's and link to the findings that motivate them, with how widespread and well supported each is.

**Comparisons** distinguish improvements, regressions and inconclusive differences with a label, shape and color. Each difference shows how strong its evidence is and the runs that showed it in the baseline and with the change. Without their frames, differences fit a table of how each actor fared.

**Actors** show whether they are a person or an AI agent, with the agent configuration where it matters.

## Visual foundations

### Color

Define primitive color scales in OKLCH so steps are perceptually consistent. Give each step a fixed role: backgrounds, borders, solid fills, then text. Define dark scales independently rather than reversing light ones. The spark and illustration colors are the exceptions: name them for what they mark or draw, since neither is built from scales.

Use neutral grays, without hue, and a near-black dark theme. Use mulberry as the accent, for Friction’s icon, its interpretation, the primary action of a dialog or form, and the flag that marks the goal in a drawing. Keep the spark, a hot pink, for marking a finding and nothing else, such as the finding that matters most or the step it points to, and the sparks of Friction’s icon: never an action, a status or text, so it stays the one hot thing on a screen. Friction’s words about a finding stay in the accent, as its interpretation. In dark, make the primary action tonal, a deep fill with light text and a 3:1 edge, so it doesn’t glare. Keep selection, the current item and links neutral or quiet: links use a low-chroma color with a subtle underline. Fill the current item a step past hover, so the two never look alike. Fill a checked checkbox in the strongest neutral, and mark a checked radio button with a ring and a dot in it. Use red for errors a person can fix, amber for what needs attention, such as an interrupted run, and green for success, each alongside an icon and words. Draw every component’s tones from one set: neutral, success, warning and error for messages and outcomes, each with a text color, a surface and an edge, and Friction’s interpretation for what it classifies, such as a hypothesis. Tint badges, notices and toasts with their tone’s surface, so the tone shows at a glance; a neutral one keeps its material’s fill. Red also marks actions that can’t be undone, such as deleting. Use red for nothing else.

Build semantic roles on top of the scales, sharing a value only between roles that mean the same. Components and features use semantic roles only. Design and verify light and dark themes together, following the system setting unless the developer overrides it for the page or a section.

Identify runs by number rather than color: they repeat a scenario, so a color would carry no meaning. Apply a categorical palette in a fixed order to distinguish actors, and a diverging palette for comparisons. Size charts to their surface rather than to fixed dimensions.

### Typography

Use IBM Plex Sans for interface and reading text and IBM Plex Mono for records. Set identifiers in IBM Plex Mono, which keeps characters such as 0 and O, or I and l, distinct, except where a citation follows text, which it matches, as in writing. Name text styles by role and size in pixels, such as `interface.14`, using weight and size for hierarchy, and let each role carry its weight rather than adding one:

- **Interface** for controls and compact information.
- **Label**, medium, for what names something, such as a control, a field, a group or a key.
- **Reading** for findings, explanations and other prose.
- **Heading**, medium, for what titles a page, a section or a finding.
- **Record** for records, identifiers and code.

### Icons

Use Lucide icons at 16px beside interface text and 12px in badges, with a 1.2px line, and 1px in dark mode, where light lines look heavier. Give each concept a person navigates to one icon wherever it appears, and keep the flag for the goal. Let an icon support a label rather than replace it. Show an icon alone only for familiar actions in a toolbar, or for the views in the shell’s rail where the sidebar doesn’t fit, and name each in a tooltip and for assistive technologies. Friction’s own icon is sparks thrown from one point, fading to a white-hot head, on a mulberry tile with the interface’s only gradient. Use `brand/favicon.svg`, with three bolder sparks, below 48px, and `brand/icon.svg` above. Keep the mole out of it, as something to discover in the product.

### Drawings

Draw a scene from the mole’s world where a whole view has nothing to show and a scene helps explain why. The mole stands for the actor, digging towards its goal: the flag planted in its nest. Each scene is a cross-section, showing what happens underground, where roots across the way stand for friction.

Until a view has something to show, it draws its own scene:

- **Findings**: roots across the mole’s way.
- **Experiences**: two moles digging their own ways to the same nest.
- **Investigations**: a lens showing the mole at a root beneath a sprout.
- **Changes**: the roots cut and the mole still on its way.

Something that isn’t found, in any view, has one scene: the tunnel turns back short of the nest. A view that fails to load, or has no results for its filters, draws no scene: its words say what happened.

Draw every scene on the same stage: the same ground line, scale and mole, with the nest in the same place wherever it appears. Draw from the illustration colors, in light and dark, and with lines in the text color in forced colors. The mole never speaks: the words beneath a scene say what happened. Start a scene where the words beneath it start. Keep the mole out of everything else, such as evidence, panes, tables, dialogs, notices and toasts.

### Space and surfaces

Use a 4px spacing scale, a comfortable reading measure for prose and targets that meet the WCAG 2.2 minimum size. Keep small controls in proportion with the text beside them: a checkbox, radio button or switch no taller than 16px.

Define a few named materials, each combining fill, border, radius and shadow: the page, a panel, a popover and a modal. Keep surfaces flat: panels share the page’s fill and stand apart by their borders. Lift popovers and modals with a shadow, and with a lighter fill in dark, where shadows barely show. Soften corners as things grow: badges, checkboxes and keycaps least, then controls, then panels and popovers, and dialogs most. When something sits close inside another’s corner, such as a menu’s items in its popup, round it to the container’s radius less the space between, so their curves run parallel. Round a popover of a single line, such as a tooltip, like a control. Keep tables, the shell’s lines and drawings square. Avoid nesting materials. Give fields, checkboxes, radio buttons and switches the same edge with 3:1 contrast against their surface, since it shows where to type or choose. Raise buttons that stand on their own, such as a form’s, with a fill of their own, a quiet edge and a soft shadow, rather than drawing them around: their label already says what they are. In dark, keep their fill a step lighter than a dialog’s, so they stay raised in one. Raise a selected segment the same way. Make actions within something else plain, with no edge until hovered, since a label or a familiar icon already shows them. The sidebar’s buttons, such as search, are plain too, so they read as one list with its links. Set a list’s filters into it, with a sunken fill and a panel’s edge rather than raised like a button, with their remove button inside: a filter’s chevron already shows it opens a menu, and the quiet edge keeps the filters part of the list they narrow. Keep clearing them plain. Keep the edges that organize content quiet. Let what scrolls within a popup or a panel fade where there’s more to see, rather than meet a line, and leave the page the system’s scrollbar. In the shell, a line sets the sidebar apart, and quieter lines that stop short of their ends set the header and pane apart from the page. Separate content within a surface with space and borders. In dense content, such as a table's rows, prefer space and plain separators to bordered chips.

### Focus

Show keyboard focus on the control itself rather than with a ring around it. Underline a focused control's label, or put a bar beneath its icon when it has only an icon, and tint controls without a fill of their own in slate, the link color, so focus stays distinct from hover. Thicken a focused field's edge in slate, inside the field. Mark a focused region, such as a tab panel, with a bar on its leading edge, and thicken a focused link's underline. Keep the system outline in forced colors.

### Keyboard

Follow the keyboard patterns people already know for each kind of control, such as arrow keys in a list, and borrow common keys from other tools rather than inventing new ones. Keep single keys to what has focus, so a stray press elsewhere does nothing. Show a shortcut wherever its action appears, in plain keys that stay quieter than its name, and make every action reachable from the command palette, with or without one.

### Motion

Use short, quiet transitions to show where something came from and where it went. Grow detail shown in place to its height, so what follows moves with it. Fade what opens over the page in as it grows a little, from what opened it, from its middle for a dialog, or from its top for a launcher such as the command palette. Fade tooltips without growing them, since they come and go as the pointer moves. Close a little faster than you open, keep the slow duration for movement across a distance, and keep animations interruptible. With reduced motion, everything changes at once.

## Structure

Organize tokens in three tiers. **Primitives** define the available values. **Semantic tokens** give them meaning for each theme, with their purpose described. **Component values** stay in each component’s recipe. Keep each recipe beside its component and register it in the preset with every variant generated, so the preset alone gives an application the component styles.

The design system is a [foundation package](development-environment.md#workspace-organization) with three layers. Place each piece by what would make it change.

- **Tokens and themes** define shared values, text styles and document defaults.
- **Components** build on Base UI and own their presentation, states, interaction and accessibility.
- **Patterns** present what several capabilities show the same way, such as records, citations of evidence and Friction’s interpretation.

Patterns accept presentation props rather than domain types, so the design system never depends on a capability. Build compositions used by a single capability, such as a finding’s page, with that capability from components and patterns. When one needs a presentation the design system lacks, add it as a generic component, such as a status, rather than adding the composition.

Public components accept no `className` or `style`. Features arrange them with layout components and write styles only for arrangements those can’t express. When several features need a new presentation, add it to the design system.

## Safeguards

Extend the [quality safeguards](development-environment.md#quality-safeguards) with checks specific to the design system:

- Restrict styles to tokens with Panda’s strict checks, which recipes get by being defined with `defineStrictRecipe` or `defineStrictSlotRecipe`, and global styles with `satisfies`. Outside token definitions, reject raw CSS variables, which [escape them](technical-findings.md#web-application), Panda’s escape hatch, primitive colors and theme conditions.
- Disallow style props in feature code and limit feature styles to layout properties.
- Prevent the design system from importing capabilities.
- Check that public exports honor the component contract and that every semantic token is defined in both themes.
- Check the contrast of declared text and background pairs, control edges and focus indicators in both themes against WCAG 2.2 AA.
- Check stories for accessibility, interactions and visual regressions in both themes and with forced colors.

## Documentation

Use Storybook as the reference for the design system, for people reading about a component and checking how it looks. Group components by what they’re for, such as feedback or forms, so the ones a person chooses between sit together. Show its states with realistic synthetic data and keep the guidance readable as text for coding agents.

Give each component a docs page generated from its code, so its props stay accurate and its guidance sits beside what it describes:

- Write its guidance in the component’s description, its root’s for a compound component, or the stories’ for a family such as the figures: what it is, then **When to use**, **Avoid** and **Accessibility**.
- Start its stories with a **Playground** that a person can try every prop in. A compound component lists the props of each part instead, and one opened and closed by its caller, such as a confirmation, lists its props.
- Make each other story an example worth reading, with a sentence-case name and a description. Render the state it shows, since play functions don't run on docs pages: they check it. Tag stories that only test behaviour `!dev` and `!autodocs`, which keeps them off the sidebar and the page while they still run.

The design system lives in `foundations/design-system`. Run its Storybook with `vp run storybook` from the root. `vp test` runs every story as a test, with accessibility checks, under the light and dark system settings and with forced colors. It compares each story's final state with a reference screenshot in `screenshots/`, but only in the browser the references come from: Chromium in Playwright's Docker image, since text renders differently from one machine to another. With Docker running, `node tools/reference-browser.ts` starts it from the root, or finds it running, and prints the endpoint to set as `FRICTION_REFERENCE_BROWSER`, which includes the secret that keeps others out; `node tools/reference-browser.ts stop` stops it. CI always uses it. It runs for amd64, as CI does; whether Apple silicon, emulating amd64, renders the same is unconfirmed. Without it, the stories run in a local browser and skip the comparison, so check visual changes with it. After an intended visual change, run `vp test run --update` with it and review the changed images. It can update every story even when given a path, so check which images changed. When a comparison fails in CI, the run's `screenshot-diffs` artifact holds the actual and diff images, or the new reference for a story that has none.

### Export it as an artifact

`vp run export-design-system` writes the design system to `foundations/design-system/export/output/` as a Design System artifact in Claude holds it, so people and agents can design with it outside this repository. It takes the tokens, styles, types and guides from the code, and shows the stories running on the real components. Written parts live in `export/`:

- `content/` holds the brand guidance, which condenses this document. Keep the two in step.
- `examples.tsx` holds an example of each component for its guide.
- `shown.ts` lays out each component's stories and names those to leave out. New documented stories show by themselves.

The export stops when a component has no description or example, the guidance or `shown.ts` names something that's gone, or a preview fails to render. A test runs it, so these surface with the change that causes them.

An artifact doesn't follow the code by itself. After exporting, ask Claude to update it: send the files under `project/` that differ, and upload the images under `assets/` whose hash in the `meta` of `tokens.json` changed, and remove what an earlier export added that this one no longer has. Keep what people added or changed on the page, and the artifact's own `design-system.json`, which lists its uploads.

See also [Product vision](product.md), [Strategy](strategy.md), [Experience principles](experience.md), [Engineering principles](engineering.md), [Technology stack](technology-stack.md) and [Development environment](development-environment.md).
