import { defineSemanticTokens, defineTokens } from "@pandacss/dev";

/** Steps of the 4px scale that spacing and sizes share. */
export const spacingSteps = [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 16] as const;
const space = Object.fromEntries(spacingSteps.map((step) => [step, { value: `${step / 4}rem` }]));

export const scales = defineTokens({
  spacing: {
    ...space,
    // Centers a line of text in a target, while a second line can follow.
    lineInTarget: { value: "calc(({sizes.targetMin} - 1lh) / 2)" },
    // Centers a switch's thumb in its track, as far from each side.
    switchInset: {
      value: "calc(({sizes.switchHeight} - {sizes.switchThumb}) / 2 - {borderWidths.thin})",
    },
    // Centers a scrollbar's thumb in it.
    scrollbarInset: { value: "calc(({sizes.scrollbarWidth} - {sizes.scrollbarThumb}) / 2)" },
    // How far a switch's thumb slides when on: across its track, less its
    // edges, insets and the thumb itself.
    switchTravel: {
      value:
        "calc({sizes.switchWidth} - 2 * ({borderWidths.thin} + {spacing.switchInset}) - {sizes.switchThumb})",
    },
  },
  sizes: {
    ...space,
    full: { value: "100%" },
    // One line of the text an element sits in.
    line: { value: "1lh" },
    // A comfortable measure for Reading text.
    measure: { value: "38rem" },
    // WCAG 2.2 minimum target size, and the size most controls use.
    targetMin: { value: "1.5rem" },
    control: { value: "2rem" },
    // For dense headers and toolbars.
    controlSmall: { value: "1.75rem" },
    // The window's height, as the shell fills it.
    viewport: { value: "100dvh" },
    // The shell's sidebar, its rail where it doesn't fit, a row's icon with
    // its padding, and the pane beside its main content.
    sidebar: { value: "16.5rem" },
    rail: { value: "3rem" },
    pane: { value: "22rem" },
    // A dialog's width, enough for a short form and its explanation.
    dialog: { value: "30rem" },
    // An empty view's block: its scene, and what it says beneath.
    emptyState: { value: "22.5rem" },
    // A toast's width, enough for a sentence and its action.
    toast: { value: "22.5rem" },
    // A command palette's width, enough for a result and where it sits, and
    // its results' height, enough for about ten.
    commandPalette: { value: "36rem" },
    commandPaletteResults: { value: "28rem" },
    // A command palette's result, roomier than a menu's item, as in a launcher.
    commandResult: { value: "2.25rem" },
    // A number field's width, enough for a long number and its unit.
    numberField: { value: "12rem" },
    // A switch: as tall as a checkbox, so it keeps in proportion with the
    // text beside it, and wide enough for its thumb to travel.
    switchWidth: { value: "1.75rem" },
    switchHeight: { value: "1rem" },
    switchThumb: { value: "0.625rem" },
    // A scrollbar, wider than its thumb, to be easier to grab.
    scrollbarWidth: { value: "0.625rem" },
    scrollbarThumb: { value: "0.375rem" },
    // The least a shortened name shows before the names around it give way.
    shortened: { value: "8rem" },
  },
  radii: {
    none: { value: "0" },
    // Corners soften as things grow, and what sits inside something is never
    // rounder than it, less the space between: a menu's items inside its popup.
    // A badge, checkbox or keycap.
    sm: { value: "4px" },
    // A control: a button, field, chip or navigation link.
    md: { value: "6px" },
    // A panel, popover, notice or record.
    lg: { value: "8px" },
    // A dialog, the largest thing on the page.
    xl: { value: "12px" },
    // A circle, such as a radio button.
    full: { value: "9999px" },
  },
  zIndex: {
    // Above a link stretched over its row, such as a row's checkbox.
    above: { value: "1" },
    // Toasts, above dialogs and their backdrops, which open after them.
    toast: { value: "10" },
    // Popups, such as menus and tooltips, above toasts, so a toast's own
    // tooltip shows whole.
    popup: { value: "20" },
  },
  aspectRatios: {
    square: { value: "1 / 1" },
  },
  borderWidths: {
    thin: { value: "1px" },
    focus: { value: "2px" },
    // Marks a region along its leading edge, such as Friction's interpretation.
    bar: { value: "2px" },
    // Half a progress bar's height inside its edge, so the edges of what's
    // done meet and fill it in forced colors, which paint borders but not fills.
    progress: { value: "2px" },
    // Half a switch's thumb, so its edge fills it when on in forced colors,
    // where on and off then differ in more than where the thumb sits.
    thumb: { value: "calc({sizes.switchThumb} / 2)" },
  },
  opacity: {
    // Fades a control that isn't available, in forced colors too.
    disabled: { value: "0.5" },
    // Before something fades in, and after it fades out.
    hidden: { value: "0" },
    // Undoes a fade, such as a button's within something already faded.
    opaque: { value: "1" },
  },
  durations: {
    fast: { value: "100ms" },
    normal: { value: "160ms" },
    // For something that moves across a distance, such as a stack of toasts
    // fanning out.
    slow: { value: "250ms" },
  },
  easings: {
    standard: { value: "cubic-bezier(0.2, 0, 0, 1)" },
  },
  animations: {
    // One turn as something advances, such as a run taking a step. It ends,
    // so nothing moves for long beside what a person is reading.
    spin: { value: "spin 0.8s {easings.standard}" },
    // Turns steadily while something loads. With reduced motion, it stays still.
    loading: { value: "spin 1s linear infinite" },
    // Fades in and out while a placeholder waits for content. With reduced motion, it stays still.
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
