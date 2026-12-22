import { defineSlotRecipe } from "@pandacss/dev";

import { focusTint, focusUnderline } from "../../theme/focus.ts";
import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot =
  | "root"
  | "caption"
  | "label"
  | "origin"
  | "spoken"
  | "content"
  | "text"
  | "long"
  | "rest"
  | "more"
  | "closed"
  | "opened";

export const record = defineSlotRecipe({
  className: "record",
  description: "Part of an Experience, exactly as captured.",
  slots: [
    "root",
    "caption",
    "label",
    "origin",
    "spoken",
    "content",
    "text",
    "long",
    "rest",
    "more",
    "closed",
    "opened",
  ],
  base: {
    // Set into its surroundings rather than framed. Forced colors drop the
    // fill and show the transparent border instead.
    root: {
      margin: "0",
      overflow: "hidden",
      background: "surface.sunken",
      borderWidth: "thin",
      borderStyle: "solid",
      borderColor: "transparent",
      borderRadius: "lg",
    },
    // What it is and where it came from, with its copy button at the end.
    caption: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "2",
      paddingBlockStart: "1",
      paddingInlineStart: "3",
      paddingInlineEnd: "1",
      textStyle: "interface.12",
      color: "text.muted",
      // Its copy button follows the Record's corner, less the space between.
      "& button": { borderRadius: "sm" },
    },
    label: { color: "text.default" },
    // Brief, after a gap, in place of a separator.
    origin: { marginInlineStart: "2" },
    // The origin in full, for assistive technologies.
    spoken: { srOnly: true },
    content: { paddingBlockEnd: "2", paddingInline: "3" },
    text: {
      margin: "0",
      textStyle: "record.13",
      whiteSpace: "pre-wrap",
      overflowWrap: "anywhere",
    },
    long: { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "1" },
    // Hidden as a block, since inline text can't be. Once shown, it carries
    // on from where the text was cut, on its line or the next.
    rest: { display: "block", "&[data-open]": { display: "inline" } },
    // Shows the rest of long text, or only its first lines again.
    more: {
      minHeight: "targetMin",
      padding: "0",
      textStyle: "interface.12",
      fontWeight: "medium",
      color: "text.default",
      background: "transparent",
      borderStyle: "none",
      cursor: "pointer",
      _hover: { textDecorationLine: "underline" },
      _focusVisible: { ...focusUnderline, ...focusTint },
    },
    closed: { "[data-panel-open] > &": { display: "none" } },
    opened: { "button:not([data-panel-open]) > &": { display: "none" } },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
