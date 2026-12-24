# An SVG kept its own colors in forced colors

The drawings in empty states set their color, fills and strokes from
semantic tokens. In forced colors, Chromium left them as they were: an SVG's
`forced-color-adjust` is `preserve-parent-color`, which forces only a color it
inherits, and it never forces `fill` or `stroke`. White faces showed as solid
blocks on a black canvas, and the error's sparks stayed red. Lucide icons
looked fine only because they inherit `currentColor` from forced text.

Setting `forced-color-adjust: auto` on the drawing didn't help its fills.
What worked: in forced colors, the drawing inherits the surrounding text's
color, draws every line in `currentColor` and fills faces with `Canvas`. The
forced-colors story project caught it through a computed style check, before
any screenshot was reviewed.

`Canvas` first went in as a keyword like `transparent`, on the belief that it
looks the same in every theme. It doesn't: outside forced colors it follows
`color-scheme`, white in light and near-black in dark, so a component could
have used it in place of a surface's semantic token. An independent review
found it. The lint rule now allows `canvas` only within `_highContrast`.
