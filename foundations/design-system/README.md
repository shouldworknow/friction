# Design system

The components and visual rules behind Friction's web interface. The [experience principles](../../docs/product/experience.md) say what it should feel like.

To build a screen, start from the components in Storybook. Each one's page, generated from its code, says when to use it. Read the [colors](#colors) and [writing](#writing) rules too.

## Colors

Each color has one meaning. Always pair it with text, shape or an icon.

- **Neutral:** everything by default, including selection.
- **Mulberry:** Friction's interpretation, and the primary action of a dialog or form.
- **Hot pink:** the spark that marks a finding, and nothing else.
- **Slate:** links and keyboard focus.
- **Red:** errors a person can fix, and actions that can't be undone.
- **Amber:** what needs attention, such as an interrupted run.
- **Green:** success.

## Writing

- Use [glossary](../../docs/glossary.md) terms, in lower case within the interface, as in "3 runs".
- Use sentence case for labels and headings.
- Name actions by what they do, and explain consequences where someone decides.
- Cite evidence briefly in parentheses, such as (R2 S14) for step 14 of run 2.

## Where a change belongs

- **Tokens and themes** define shared values, text styles and document defaults.
- **Components** build on Base UI and own their presentation, states, interaction and accessibility.
- **Patterns** present what several capabilities show the same way, such as records and citations. Before adding one, name the capabilities that will share it.

Patterns take presentation props, never domain types. Something only one capability uses, such as a finding's page, belongs with that capability. If it needs a presentation that's missing here, add a generic component.

Components accept no `className` or `style`. Features arrange them with layout components.

Primitive tokens hold values, semantic tokens give them meaning in each theme, and recipes hold component values. Components and features use semantic tokens only. Keep each recipe beside its component and register it in the [preset](src/preset.ts) with every variant generated. Define it with `defineStrictRecipe` or `defineStrictSlotRecipe`.

Lint and tests enforce most of this, along with contrast, accessibility and theme coverage.

## Visual details

Token descriptions and component guidance cover the rest.

- **Color.** Design dark scales independently instead of reversing light ones. Share a value between roles only when they mean the same. Give actors a categorical palette in a fixed order, and comparisons a diverging one.
- **Type.** IBM Plex Sans for the interface and IBM Plex Mono for records and identifiers. A citation that follows text matches the text.
- **Icons.** One icon per concept, wherever it appears. Lines are 1.2px, or 1px in dark mode, where light lines look heavier. Use `brand/favicon.svg` below 48px and `brand/icon.svg` above.
- **Size.** Use a 4px spacing scale and WCAG 2.2 minimum targets. Checkboxes, radio buttons and switches are no taller than 16px.
- **Corners.** Round them more as things grow. Inside another corner, use the outer radius less the space between. Tables and the shell's lines stay square.
- **Edges.** Anything a person types in or chooses has an edge with 3:1 contrast. Buttons that stand alone are raised. Actions inside something else are plain until hovered.
- **Scrolling.** Fade the edge of what scrolls inside a popup or panel. Leave the page the system's scrollbar.
- **Focus.** Show it on the control itself, distinct from hover. Keep the system outline in forced colors.

### Scenes

Use a scene only where a whole view has nothing to show, and only to explain why. Keep the mole out of everything else.

Every scene is a cross-section on the same stage: the same ground line, scale and mole, with the flag in its nest as the goal. Roots across the way stand for friction. The mole never speaks. Words beneath the scene say what happened.

- **Findings:** roots across the mole's way.
- **Experiences:** two moles digging their own ways to the same nest.
- **Investigations:** a lens showing the mole at a root.
- **Changes:** the roots cut and the mole on its way.
- **Not found, in any view:** the tunnel turns back short of the nest.

A view that fails to load or has no results for its filters uses words alone.

## Document a component

Run `vp run storybook` from the repository root. Each component's page is generated from its code.

- Write its description as what it is, then **When to use**, **Avoid** and **Accessibility**.
- Start with a **Playground** story. A compound component lists the props of each part instead.
- Make every other story an example worth reading, with a sentence-case name, a description and realistic synthetic data. Render the state it shows, because play functions don't run on docs pages.
- Tag stories that only test behavior `!dev` and `!autodocs`.

## Check how it looks

`vp test` runs every story in light, dark and forced colors, with accessibility checks. It compares screenshots only in the reference browser, because text renders differently on each machine. CI always uses it.

To compare locally, start Docker and run this from the repository root.

```sh
node tools/reference-browser.ts
```

Set `FRICTION_REFERENCE_BROWSER` to the endpoint it prints, which contains a secret. Add `stop` to the command to stop it. It runs for amd64, and we haven't confirmed that Apple silicon renders the same.

After an intended change, run `vp test run --update` and review every changed image. It can update all stories even when you give it a path. When CI fails, download its `screenshot-diffs` artifact.

## Export it as an artifact

People and agents can design with Friction's components outside this repository, from a Design System artifact in Claude. To write its files to `export/output/`, run this from the repository root.

```sh
vp run export-design-system
```

Tokens, styles, types, guides and previews come from the code. The rest is in `export/`:

- **`content/`** holds guidance for people without this repository. Update it when the rules on this page change.
- **`examples.tsx`** holds an example of each component. A new component needs one.
- **`shown.ts`** lays out each component's stories and names those to leave out. New documented stories show by themselves.

The export stops when a component has no description or example, when `content/` or `shown.ts` names something that's gone, or when a preview fails to render. A test runs it, so these surface with the change that causes them.

An artifact doesn't follow the code by itself. After exporting, ask Claude to update it:

- Send the files under `project/` that differ.
- Upload the images under `assets/` whose hash changed in the `meta` of `tokens.json`.
- Remove what an earlier export added and this one doesn't have.
- Keep what people added or changed on the page, and the artifact's own `design-system.json`, which lists its uploads.
