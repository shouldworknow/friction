import { defineSlotRecipe } from "@pandacss/dev";

import { currentItem } from "../../theme/current.ts";
import { focusTint, focusUnderline } from "../../theme/focus.ts";
import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot = "root" | "step" | "row" | "number" | "summary" | "time" | "details";

export const timeline = defineSlotRecipe({
  className: "timeline",
  description: "The steps of a Run in order, the current one open with its Records.",
  slots: ["root", "step", "row", "number", "summary", "time", "details"],
  base: {
    root: { display: "flex", flexDirection: "column", margin: "0", padding: "0" },
    step: {
      listStyle: "none",
      borderRadius: "md",
      // A step a citation leads to stops short of the pane's edge.
      scrollMarginBlock: "4",
    },
    row: {
      display: "grid",
      // The step's number, what happened, and when.
      gridTemplateColumns: "{sizes.6} minmax(0, 1fr) auto",
      columnGap: "2",
      alignItems: "baseline",
      alignContent: "center",
      minHeight: "control",
      paddingBlock: "1",
      paddingInline: "2",
      borderRadius: "sm",
      textStyle: "interface.13",
      color: "text.default",
      textDecorationLine: "none",
      transitionProperty: "background-color",
      transitionDuration: "fast",
      transitionTimingFunction: "standard",
      "a&": { _hover: { background: "surface.hover" } },
      "&[aria-current=step]": currentItem,
      _focusVisible: { ...focusUnderline, ...focusTint },
    },
    number: {
      textStyle: "record.12",
      color: "text.muted",
      textAlign: "end",
      fontVariantNumeric: "tabular-nums",
    },
    summary: { minWidth: "0", overflowWrap: "anywhere" },
    time: { textStyle: "record.12", color: "text.muted", fontVariantNumeric: "tabular-nums" },
    details: {
      display: "flex",
      flexDirection: "column",
      gap: "2",
      paddingInline: "2",
      paddingBlockEnd: "2",
    },
  },
  variants: {
    format: {
      // A call, as the Actor made it.
      code: { summary: { textStyle: "record.12" } },
      // What the Actor said, in its words.
      quote: { summary: {} },
    },
    current: {
      // Framed and open, without moving the steps around it. An outline
      // takes no room, and forced colors keep it.
      true: {
        step: {
          marginBlock: "1",
          outlineStyle: "solid",
          outlineWidth: "thin",
          outlineColor: "border.default",
        },
      },
      false: {},
    },
  },
  defaultVariants: { format: "code" as const },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
