Friction helps developers understand and improve how humans and AI agents experience software. Its interface should feel curious, perceptive, understated and precise: neutral surfaces, generous space, one deep mulberry accent, and one hot spark on the finding that matters most.

## The rules that matter most

- **Lead with what matters.** Give the most prominence to findings with the greatest consequences, the strongest evidence and the widest recurrence. Keep the rest a step away.
- **Keep the environment calm.** Use `surface-page` and `surface-panel`, set apart by `border-default`. Keep actions quiet: a view offers secondary buttons, and one filled primary button completes a dialog or form.
- **Separate observation from interpretation.** Show records verbatim in `record-13` on `surface-sunken`. Mark what Friction concludes with `interpretation-text`, `interpretation-surface` and `interpretation-edge`. A reader should always be able to tell which is which.
- **Keep evidence within reach.** Open it beside the finding it supports, and keep scroll position, selection and unfinished work.
- **Be precise.** Align related values on a common edge, use tabular figures for anything compared, and give units.
- **Show differences honestly.** Never reduce evidence to a single score. Make an inconclusive result look inconclusive.
- **Never rely on color alone.** Pair every color that means something with words, a shape or an icon.

## Writing

Use plain language and the terms in the Glossary, in lower case like any other word: “Delete this investigation?” or “3 runs”.

- Write labels and headings in sentence case. Keep capitals for names and the start of a sentence.
- Name actions by what they do: “Start investigation”, “Compare after a change”, “Try again”.
- Say what happened, then what it means or what to do. “Run 3 was interrupted after step 9.” then “The connection to the server closed. The evidence up to step 9 is kept.”
- Explain consequences where someone decides. “Delete this investigation?” then “Its 3 runs and their evidence go with it. You can’t undo this.”
- An error says how to fix it: “Use only letters, digits and hyphens, such as acme-inc.”
- Say how the parts of a line relate, as in “Finished in 18 steps”, or set them apart with space. Don’t use a middle dot, which turns a line into fragments.
- Cite evidence in parentheses, as in writing: (R2 S14) is step 14 of run 2.
- Friction speaks of itself by name: “Friction will say when it finishes.” Use “you” for the person when it helps, and avoid “we”.
- No emoji, no exclamation marks, no urgency. Personality comes through in the writing, small interactions and the mole.

## Color

Use the semantic colors. The numbered scales (`gray-light-1` to `green-dark-12`) are the primitives they’re built from, listed for reference: don’t use them directly. Each step has a fixed role: 1 and 2 are backgrounds, 3 to 5 component fills, 6 to 8 borders, 9 and 10 solid fills, 11 and 12 text.

- **Neutrals carry the interface.** Set text in `text-default`, and supporting text in `text-muted`. Grays have no hue, and dark is near black.
- **Mulberry is the accent**, for Friction’s icon, its interpretation, the one primary action of a dialog or form, and the flag in a drawing. Fill a primary button with `accent-solid`, edge it with `accent-edge` and set its label in `accent-on-solid`. In dark it turns tonal, so it doesn’t glare.
- **`spark` marks a finding and nothing else**, such as the finding that matters most or the step it points to. Never use it for an action, a status or text. It stays the one hot thing on a screen.
- **Selection is neutral.** Fill the current item with `surface-selected`, a step past `surface-hover`. Fill a checked checkbox with `choice-checked`.
- **Links are quiet**: `link-text` with a `link-underline`.
- **Tones say how something went**: success, warning and error, each with a `-text`, a `-surface` and a `-border`, always beside an icon and words. Warning is for what needs attention, such as an interrupted run; error is for what a person can fix.
- **Red also marks what can’t be undone**, through the `destructive-` colors. Use red for nothing else.
- **A change is not an outcome.** Mark an improvement with `change-better` and a regression with `change-worse`, with an arrow and a word, never with success or error.
- **Number runs, don’t color them.** They repeat a scenario, so a color would carry no meaning.
- The one gradient is the tile of Friction’s icon. Don’t add others.

Every text color reads at 4.5:1 or better on every surface in both themes, and every control edge holds 3:1. Each token’s note names the grounds it reads on.

### Themes

Light and dark are designed together and separately tuned, not reversed. Set `data-theme="light"` or `data-theme="dark"` on the page or a section of it. Friction’s own application follows the system’s setting unless a person overrides it, so read `prefers-color-scheme` and set the attribute yourself.

## Type

IBM Plex Sans for the interface and reading, IBM Plex Mono for records and identifiers. Styles are named by role and size in pixels, and each role carries its own weight, so never add one. Only 400 and 500 exist: there is no bold.

- **Interface** (`interface-12` to `interface-16`) for controls and compact information. `interface-14` is the default.
- **Label** (`label-12` to `label-14`), medium, for what names something: a control, a field, a group or a key.
- **Reading** (`reading-16`) for findings, explanations and other prose, no wider than `sizes-measure`.
- **Heading** (`heading-16` to `heading-25`), medium, for what titles a page, a section or a finding.
- **Record** (`record-12`, `record-13`) for records, identifiers and code. A citation inside prose matches the prose instead.

Use weight and size for hierarchy, not color. In the code a style is `interface.14`; here it is `interface-14`.

## Space and surfaces

Everything sits on a 4px scale, `spacing-1` to `spacing-16`. Use spacious layouts for findings and their explanations, and compact ones for timelines and comparisons across runs.

There are four materials, each a fill, border, radius and shadow used together. Don’t nest them.

| Material | Fill             | Border           | Radius     | Shadow            |
| -------- | ---------------- | ---------------- | ---------- | ----------------- |
| Page     | `surface-page`   | none             | none       | none              |
| Panel    | `surface-panel`  | `border-default` | `radii-lg` | none              |
| Popover  | `surface-raised` | `border-default` | `radii-lg` | `shadows-popover` |
| Modal    | `surface-raised` | `border-default` | `radii-xl` | `shadows-modal`   |

- **Surfaces are flat.** A panel shares the page’s fill and stands apart by its border. Only popovers and modals lift.
- **Corners soften as things grow**: `radii-sm` for badges, checkboxes and keycaps, `radii-md` for controls, `radii-lg` for panels and popovers, `radii-xl` for dialogs. Keep tables, the shell’s lines and drawings square.
- When something sits close inside another’s corner, give it the outer radius less the space between, so the curves run parallel.
- **Fields need an edge.** Give fields, checkboxes, radio buttons and switches `border-control`, which holds 3:1, since it shows where to type or choose.
- **Buttons that stand alone are raised**: `surface-button`, `border-button` and `shadows-control`. Buttons within something else are plain, with no edge until hovered.
- Separate content with space and quiet borders. In dense content, prefer plain separators to bordered chips.
- Let what scrolls in a popup or panel fade where there’s more to see.

## Layout

Design for desktop, with evidence beside a finding on a typical laptop. The shell is a `sizes-sidebar` sidebar, a header, the main content and a `sizes-pane` pane. The sidebar becomes a `sizes-rail` rail of icons where it doesn’t fit, and the pane moves beneath the content. A place within a view, such as an investigation, opens as a page of its own.

## States

- **Hover** washes a control with `surface-hover`.
- **Focus shows on the control itself**, not as a ring around it. Underline a focused control’s label by `border-widths-focus`, or put a bar beneath its icon when it has only an icon, and tint controls without a fill in `focus-background` with `focus-text`. Thicken a focused field’s edge in `focus-ring`, inside the field. Mark a focused region with a `focus-ring` bar on its leading edge.
- **Disabled** fades a control to `opacity-disabled`.
- **Forced colors** bring back the system’s outline.

## Keyboard

Everything works from the keyboard. Follow the keys people already know for each kind of control, and borrow common shortcuts rather than inventing them. Single keys act only on what has focus. Show a shortcut wherever its action appears, quieter than its name, and make every action reachable from the command palette.

## Motion

Use short, quiet transitions to show where something came from and where it went, eased with `easings-standard`.

- What opens over the page fades in over `durations-normal` as it grows from 97%: from what opened it, from its middle for a dialog, or from its top for the command palette. It closes in `durations-fast`.
- Detail shown in place grows to its height, so what follows moves with it.
- Keep `durations-slow` for movement across a distance, such as toasts fanning out.
- Tooltips fade without growing. With reduced motion, everything changes at once.

## Icons

Use [Lucide](https://lucide.dev) icons at 16px beside interface text and 12px in badges, with a 1.2px line, and 1px in dark, where light lines look heavier. The ones Friction draws are in Assets, Icons.

- Give each concept one icon wherever it appears: `lightbulb` for a finding, `square-mouse-pointer` for an experience, `flask-conical` for an investigation, `git-pull-request` for a change, `list-checks` for a scenario, `circle-play` for a run and `scale` for a comparison.
- Keep the flag for the goal in a drawing. Don’t use it as an icon.
- An icon supports a label rather than replacing it. Show one alone only for a familiar action in a toolbar or in the shell’s rail, and name it in a tooltip.

## Friction’s icon

Sparks thrown from one point, fading to a white-hot head, on a mulberry tile. Use `friction-icon.svg` at 48px and above, and `friction-favicon.svg`, with three bolder sparks, below that. There is no wordmark: set the name in IBM Plex Sans, medium. Keep the mole out of the icon.

## Drawings

A scene from the mole’s world stands where a whole view has nothing to show and a drawing helps explain why. The mole is the actor, digging towards its goal: the flag planted in its nest. Roots across the way are friction. The scenes are in Assets, Scenes, and `Empty` draws them.

- Findings: roots across the mole’s way. Experiences: two moles digging their own ways to the same nest. Investigations: a lens showing the mole at a root. Changes: the roots cut, and the mole still on its way. Not found: the tunnel turns back short of the nest.
- A view that failed to load, or whose filters match nothing, draws no scene. Its words say what happened.
- The mole never speaks, and appears nowhere else: not in evidence, panes, tables, dialogs, notices or toasts.
- Draw only with the `illustration-` colors, on the same ground line, and start a scene where the words beneath it start.

## Presenting the domain

- **Records** are monospace, quoted and verbatim, and show where they came from: use `Record`.
- **Observations** state plainly what happened, without the accent, in compact interface text, and cite their records with `Citation`.
- **Findings** stand on their own: what happened, why it matters and what might help. Mark one with `spark`.
- **Hypotheses** are tentative, and show the evidence that would confirm or refute them: `Interpretation` with `tentative`, or a dashed `Badge`.
- **Comparisons** give each difference a label, a shape and a color, how strong its evidence is, and the runs that showed it.
- **Actors** show whether they are a person or an AI agent, with the configuration where it matters: use `Actor`.

## Building with the components

The components are Friction’s own, on Base UI, as `window.Friction`. Load `tokens.css`, `components/bundle.css`, the two files in `components/lib`, then `components/bundle.js`.

- They need React 19, which `components/lib` holds. They don’t run on React 18.
- They take no `className` or `style`. Arrange them with `Stack`, `Inline` and `Reading`, and choose another component rather than restyling one.
- Wrap an application once in `ShortcutProvider`, `ToastProvider` and `Announcer`, or use `Shell.Root`, which provides them. Give links your router with `LinkProvider`.
- Pass an icon as a component, from `Friction.icons` or `Friction.conceptIcons`: `<Button icon={Friction.icons.Plus}>New investigation</Button>`.
- Start from what a person needs to do, then read **When to use** and **Avoid** for the closest component. They point to the right one when it’s another.

| To                                        | Use                                               |
| ----------------------------------------- | ------------------------------------------------- |
| Say something about the page that stays   | `Notice`                                          |
| Confirm what a person just did            | `ToastProvider`, with `useToast`                  |
| Say where a run is                        | `Status`                                          |
| Stand in for a view with nothing to show  | `Empty`, or `ErrorState` when it failed           |
| Ask before something that can’t be undone | `Confirmation`                                    |
| Choose from a short list, or a long one   | `Select`, or `Combobox`                           |
| Turn something on at once                 | `Switch`; in a form a person submits, `Checkbox`  |
| Switch between views of one thing         | `Tabs`; between a workspace’s views, `Navigation` |
| Go to another page                        | `Link`, never a `Button`                          |

## Not carried over

- Values worked out from others with `calc()`, `1lh` or `100dvh`, the icon line widths and the backdrop’s opacity live in `components/bundle.css` rather than as tokens.
- The JSON tree and the tooltip are internal in the code: `Record` and `Button` show them.
- The design calls for a categorical palette for actors and a diverging one for comparisons. The code defines neither yet, so there are no chart colors here.
