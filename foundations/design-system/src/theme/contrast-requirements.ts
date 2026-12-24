import { definitions } from "./definitions.ts";
import { semanticColors } from "./semantic-colors.ts";

interface Requirement {
  foreground: string[];
  background: string[];
  minimum: number;
  /** Whether it counts on a wash too, unless it says otherwise. */
  besideWash?: boolean;
}

/**
 * The contrast each role needs against others, from WCAG 2.2 AA. A name
 * covers a role or a group of roles, such as `surface`. A wash, such as
 * `surface.hover`, counts over each surface listed with it that it can sit
 * on: those things are shown on, rather than controls or states.
 */
export const requirements: Requirement[] = [
  {
    foreground: [
      "text",
      "link.text",
      "change",
      "focus.text",
      "interpretation.text",
      "error.text",
      "warning.text",
      "success.text",
      "destructive.text",
    ],
    background: ["surface", "selection", "focus.background", "interpretation.surface"],
    minimum: 4.5,
  },
  // A notice's words, and a control within it, hovered or not.
  {
    foreground: ["text", "link.text", "error.text", "warning.text", "success.text"],
    background: ["error.surface", "warning.surface", "success.surface", "surface.hover"],
    minimum: 4.5,
  },
  // A change's badge.
  { foreground: ["change"], background: ["changeSurface"], minimum: 4.5 },
  {
    foreground: ["border.control", "focus.ring"],
    background: ["error.surface", "warning.surface", "success.surface", "interpretation.surface"],
    minimum: 3,
  },
  { foreground: ["accent.onSolid"], background: ["accent.solid", "accent.hover"], minimum: 4.5 },
  {
    foreground: ["destructive.onSolid"],
    background: ["destructive.solid", "destructive.hover"],
    minimum: 4.5,
  },
  { foreground: ["choice.onChecked"], background: ["choice.checked"], minimum: 3 },
  // Edges and fills that identify a control or its state.
  {
    foreground: [
      "border.control",
      "border.hover",
      "border.selected",
      "focus.ring",
      "error.edge",
      "destructive.edge",
      "choice.checked",
      "progress.fill",
    ],
    background: ["surface"],
    minimum: 3,
  },
  // A primary button and an interpretation's frame never sit on a hovered
  // row, so need only the surfaces beneath one.
  {
    foreground: ["accent.edge", "interpretation.edge"],
    background: ["surface"],
    minimum: 3,
    besideWash: false,
  },
  { foreground: ["progress.fill"], background: ["progress.track"], minimum: 3 },
  // A graphic that marks a finding, wherever one is shown.
  { foreground: ["spark"], background: ["surface", "interpretation.surface"], minimum: 3 },
];

/** Roles that only separate or decorate, so need no minimum contrast. */
export const decorative = [
  "backdrop",
  "border.default",
  "border.quiet",
  // A button's label identifies it, so its edge only adds to its fill.
  "border.button",
  "border.strong",
  // What's done shows against it; the track itself only sets the bar's extent.
  "progress.track",
  "link.underline",
  "error.border",
  "warning.border",
  "success.border",
  // A scene is hidden from assistive technologies, and the words beneath it
  // say what it shows.
  "illustration",
];

/** Every semantic color. */
export const roles = definitions(semanticColors);

/** The roles that names cover, each a role's own or its group's. */
export const named = (names: readonly string[]) =>
  roles.filter(({ path }) => names.some((name) => path === name || path.startsWith(`${name}.`)));
