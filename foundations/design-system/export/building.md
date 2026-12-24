## Build with the components

The components are React on Base UI, as `window.Friction`. Load `tokens.css`, `components/bundle.css`, the two files in `components/lib`, then `components/bundle.js`. They need the React 19 in `components/lib` and don't run on React 18.

- They take no `className` or `style`. Arrange them with `Stack`, `Inline` and `Reading`, and choose another component rather than restyling one.
- Wrap an application once in `ShortcutProvider`, `ToastProvider` and `Announcer`, or use `Shell.Root`, which provides them. Give links your router with `LinkProvider`.
- Pass an icon as a component: `<Button icon={Friction.icons.Plus}>New investigation</Button>`. `Friction.conceptIcons` holds the one for each concept.
- Each component's guide says when to use it and what to use instead.

## Use the tokens

- Set `data-theme="light"` or `data-theme="dark"` on the page or a part of it. To follow the system, read `prefers-color-scheme` and set it yourself.
- Use the semantic colors. The numbered scales, `gray-light-1` to `green-dark-12`, are what they're made from.
- A text style carries its own weight. In code its name has a dot, as in `interface.14` for `interface-14`.
- Values worked out with `calc()`, `1lh` or `100dvh`, icon line widths and the backdrop's opacity are in `components/bundle.css` rather than tokens.
- There are no chart colors yet.
