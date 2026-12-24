# A recipe's variants overrode its disabled state

A disabled primary Button looked enabled. Its recipe set the disabled colors in
`base` and the tone's colors in `variants`. Panda emits those into the
`recipes.base` and `recipes.variants` cascade layers, and a later layer wins
whatever the selectors' specificity, so the tone's background beat
`.button:is(:disabled, …)`.

Builds, types and the accessibility check all passed, because disabled
controls are exempt from contrast. A story test that compared the computed
background with `surface.sunken` caught it. State styles that a variant also
sets belong in each variant, and story tests can check computed styles for
states that matter.
