import { defineSemanticTokens, defineTokens } from "@pandacss/dev";

/** Steps of the 4px scale that spacing and sizes share. */
export const spacingSteps = [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 16] as const;
type Step = (typeof spacingSteps)[number];

const between: Record<Step, string> = {
  0: "No space.",
  1: "Between lines that belong together, such as a title and its description, and just inside a popup's edge.",
  2: "Between an icon and its label, between buttons in a row, and above and below a table cell's content.",
  3: "At each side of a button's, field's or table cell's content, and inside a toast.",
  4: "Inside a popover, at each side of a notice, and between a page header's parts.",
  5: "Inside a dialog and between its parts, and between a form's fields.",
  6: "What hangs on a title's edge after an icon, such as an error's description.",
  8: "Above and below a page's content, and between a form's sections.",
  10: "At each side of a page's content, in the shell.",
  12: "Above and below a view that's loading.",
  16: "Above and below an empty view.",
};

const space = (describe: (step: Step) => string) =>
  Object.fromEntries(
    spacingSteps.map((step) => [step, { value: `${step / 4}rem`, description: describe(step) }]),
  );

export const scales = defineTokens({
  spacing: {
    ...space((step) => between[step]),
    belowNotice: {
      value: "10rem",
      description:
        "How far beneath a page's notice focus scrolls to, enough for one of three lines.",
    },
    lineInTarget: { value: "calc(({sizes.targetMin} - 1lh) / 2)" },
    switchInset: {
      value: "calc(({sizes.switchHeight} - {sizes.switchThumb}) / 2 - {borderWidths.thin})",
    },
    scrollbarInset: { value: "calc(({sizes.scrollbarWidth} - {sizes.scrollbarThumb}) / 2)" },
    switchTravel: {
      value:
        "calc({sizes.switchWidth} - 2 * ({borderWidths.thin} + {spacing.switchInset}) - {sizes.switchThumb})",
    },
  },
  sizes: {
    ...space(
      (step) => `The width or height of an icon or fixed part, ${step} steps of the 4px scale.`,
    ),
    full: { value: "100%", description: "All the space there is." },
    line: { value: "1lh" },
    measure: { value: "38rem", description: "A comfortable measure for reading text." },
    form: {
      value: "47.5rem",
      description: "A page's one form, wide enough for a table to choose from.",
    },
    tableChoices: {
      value: "21.25rem",
      description:
        "A table to choose rows from, enough for eight and part of the next, which shows it scrolls.",
    },
    rowLabel: {
      value: "2rem",
      description: "What citations call a row, such as S12, so the names after it line up.",
    },
    targetMin: {
      value: "1.5rem",
      description: "WCAG 2.2's minimum target size, and the size most controls use.",
    },
    control: { value: "2rem", description: "The height of a button or field." },
    controlSmall: { value: "1.75rem", description: "A control in a dense header or toolbar." },
    viewport: { value: "100dvh" },
    sidebar: { value: "16.5rem", description: "The shell's sidebar." },
    rail: {
      value: "3rem",
      description:
        "The shell's sidebar as a rail, where it doesn't fit: a row's icon with its padding.",
    },
    pane: { value: "22rem", description: "The pane beside the shell's main content." },
    dialog: {
      value: "30rem",
      description: "A dialog's width, enough for a short form and its explanation.",
    },
    emptyState: {
      value: "22.5rem",
      description: "An empty view's block: its scene, and what it says beneath.",
    },
    toast: {
      value: "22.5rem",
      description: "A toast's width, enough for a sentence and its action.",
    },
    commandPalette: {
      value: "36rem",
      description: "The command palette's width, enough for a result and where it sits.",
    },
    commandPaletteResults: {
      value: "28rem",
      description: "The most height a command palette's results take, enough for about ten.",
    },
    commandResult: {
      value: "2.25rem",
      description: "A command palette's result, roomier than a menu's item, as in a launcher.",
    },
    pickerResults: {
      value: "19.75rem",
      description: "A picker's list, enough for five and part of the next, which shows it scrolls.",
    },
    numberField: {
      value: "12rem",
      description: "A number field's width, enough for a long number and its unit.",
    },
    switchWidth: {
      value: "1.75rem",
      description: "A switch's track, wide enough for its thumb to travel.",
    },
    switchHeight: {
      value: "1rem",
      description:
        "A switch's track, as tall as a checkbox, in proportion with the text beside it.",
    },
    switchThumb: { value: "0.625rem", description: "A switch's thumb." },
    scrollbarWidth: {
      value: "0.625rem",
      description: "A scrollbar, wider than its thumb, to be easier to grab.",
    },
    scrollbarThumb: { value: "0.375rem", description: "A scrollbar's thumb." },
    timelineDot: {
      value: "0.4375rem",
      description: "What marks an entry on a timeline, an odd number of pixels, as its line is.",
    },
    shortened: {
      value: "8rem",
      description: "The least a shortened name shows before the names around it give way.",
    },
    deepTrail: {
      value: "19rem",
      description: "The least that a page's name and two steps above it take in a header.",
    },
  },
  radii: {
    none: { value: "0", description: "Tables, the shell's lines and drawings." },
    sm: { value: "4px", description: "A badge, checkbox or keycap." },
    md: { value: "6px", description: "A control: a button, field, chip or navigation link." },
    lg: { value: "8px", description: "A panel, popover, notice or record." },
    xl: { value: "12px", description: "A dialog, the largest thing on the page." },
    full: { value: "9999px", description: "A circle, such as a radio button." },
  },
  zIndex: {
    above: {
      value: "1",
      description: "Above a link stretched over its row, such as a row's checkbox.",
    },
    pinned: {
      value: "2",
      description: "What stays in place above rows that scroll, such as a table's column names.",
    },
    notice: {
      value: "2",
      description: "A page's notice, above everything that scrolls beneath it.",
    },
    toast: {
      value: "10",
      description: "Toasts, above dialogs and their backdrops, which open after them.",
    },
    popup: {
      value: "20",
      description:
        "Popups, such as menus and tooltips, above toasts, so a toast's own tooltip shows whole.",
    },
  },
  aspectRatios: {
    square: { value: "1 / 1" },
  },
  borderWidths: {
    thin: { value: "1px", description: "Every edge and divider." },
    focus: { value: "2px", description: "A focus bar, and a focused control's underline." },
    bar: {
      value: "2px",
      description: "Marks a region along its leading edge, such as Friction's interpretation.",
    },
    // Half its height, so in forced colors, which paint borders but not fills, its edges meet and fill it.
    progress: { value: "2px", description: "Fills a progress bar in forced colors." },
    // Half its height, so in forced colors its edge fills it, which tells on from off.
    thumb: { value: "calc({sizes.switchThumb} / 2)" },
  },
  opacity: {
    disabled: {
      value: "0.5",
      description: "Fades a control that isn't available, in forced colors too.",
    },
    hidden: {
      value: "0",
      description: "Before something fades in, and after it fades out.",
    },
    opaque: {
      value: "1",
      description: "Undoes a fade, such as a button's within something already faded.",
    },
  },
  durations: {
    fast: { value: "100ms", description: "Hover changes, and closing." },
    normal: { value: "160ms", description: "Opening, and growing detail in place." },
    slow: {
      value: "250ms",
      description:
        "For something that moves across a distance, such as a stack of toasts fanning out.",
    },
  },
  easings: {
    standard: {
      value: "cubic-bezier(0.2, 0, 0, 1)",
      description: "Every transition: quick to start, slow to settle.",
    },
  },
  animations: {
    spin: { value: "spin 0.8s {easings.standard}" },
    loading: { value: "spin 1s linear infinite" },
    skeleton: { value: "pulse 1.6s ease-in-out infinite" },
  },
});

export const keyframes = {
  spin: { to: { transform: "rotate(360deg)" } },
  pulse: { "50%": { opacity: "0.5" } },
};

/**
 * An icon's line: 1.2px on screen, and 1px in dark mode, where light lines on
 * a dark background look heavier. Lucide draws on a 24-unit grid scaled to the
 * icon, so each size gives the line in those units. Each size sets its own
 * values, because one derived from another wouldn't follow a dark region
 * inside a light page.
 */
export const iconLines = defineSemanticTokens.borderWidths({
  icon: {
    "16": { value: { base: "1.8px", _dark: "1.5px" } },
    "12": { value: { base: "2.4px", _dark: "2px" } },
  },
});
