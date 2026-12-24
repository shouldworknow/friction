# Features grew in the design system

Building patterns from mockups of the Finding screen filled the design
system with a capability's compositions: a Finding's page, lists of
Findings, Observations and Comparisons, Recommendations, Hypotheses and a
Run's timeline. Each took presentation props, so the rule against domain
types held, yet most were used by one capability. In Storybook, the
Patterns and Examples sections read as a product rather than a vocabulary.
Reviews checked each piece on its merits and never asked whether it
belonged.

Ten pieces moved out, to be rebuilt with their capabilities. The generic
presentation inside some of them stayed as components: a status, the
occurrences of something across a set, and badges for a change for better
or worse.

Features may only write layout styles, so a capability can't draw what the
design system lacks. Expect each capability to need a few new generic
components as it's built, and ask of every new pattern which other
capabilities will show it.
