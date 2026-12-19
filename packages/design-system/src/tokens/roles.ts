import type { Scale, Step } from "./scales.ts";

/** A step of a primitive scale, such as `gray.12`, or pure white. */
export type ColorReference = `${Scale}.${Step}` | "white";

/** A semantic role resolves to its own step in each theme. */
export interface ColorRole {
  light: ColorReference;
  dark: ColorReference;
  description: string;
}

/**
 * Semantic color roles. Components and features use these, never the scales.
 * Keys become Panda tokens, such as `colors.text.muted`.
 */
export const colorRoles = {
  surface: {
    page: { light: "white", dark: "gray.2", description: "The page behind everything else." },
    panel: {
      light: "white",
      dark: "gray.2",
      description: "A panel on the page, set apart by its border rather than its fill.",
    },
    sunken: {
      light: "gray.2",
      dark: "gray.1",
      description: "A Record or other verbatim content set into a panel.",
    },
    raised: {
      light: "white",
      dark: "gray.4",
      description:
        "A popover or dialog above the page. Lighter in dark, where shadows barely show.",
    },
    selected: {
      light: "gray.3",
      dark: "gray.4",
      description: "The item a person has selected, such as a row or a step.",
    },
    emphasis: {
      light: "slate.3",
      dark: "slate.3",
      description: "Content Friction highlights for attention. Distinct from selection.",
    },
  },
  border: {
    subtle: { light: "gray.5", dark: "gray.5", description: "Dividers within a surface." },
    default: { light: "gray.6", dark: "gray.6", description: "The edge of a panel." },
    strong: {
      light: "gray.7",
      dark: "gray.7",
      description: "Edges that need more weight than a panel's, such as a table header.",
    },
    control: {
      light: "gray.9",
      dark: "gray.9",
      description:
        "The edge of a control, such as a field, checkbox or button. 3:1 on every surface.",
    },
  },
  text: {
    default: { light: "gray.12", dark: "gray.12", description: "Body text and headings." },
    muted: {
      light: "gray.11",
      dark: "gray.11",
      description: "Supporting text, labels and metadata.",
    },
  },
  link: {
    text: { light: "slate.11", dark: "slate.11", description: "A link: quiet, low in chroma." },
    underline: {
      light: "slate.8",
      dark: "slate.8",
      description: "The subtle underline of a link.",
    },
  },
  accent: {
    solid: {
      light: "gray.12",
      dark: "gray.12",
      description: "Ink for the primary action and the current tab.",
    },
    hover: { light: "gray.11", dark: "gray.11", description: "Ink under the pointer." },
    onSolid: { light: "white", dark: "gray.1", description: "Text on ink." },
  },
  focus: {
    ring: { light: "slate.9", dark: "slate.10", description: "The keyboard focus indicator." },
  },
  selection: {
    background: { light: "slate.5", dark: "slate.6", description: "Text a person has selected." },
  },
  outcome: {
    improvement: { light: "teal.11", dark: "teal.11", description: "A change for the better." },
    regression: { light: "orange.11", dark: "orange.11", description: "A change for the worse." },
    inconclusive: {
      light: "gray.11",
      dark: "gray.11",
      description: "A difference the evidence cannot settle.",
    },
  },
} satisfies Record<string, Record<string, ColorRole>>;

export type ColorRoleGroup = keyof typeof colorRoles;
