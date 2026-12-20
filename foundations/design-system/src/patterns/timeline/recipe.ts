import { defineSlotRecipe } from "@pandacss/dev";

import { currentItem } from "../../theme/current.ts";
import { focusTint, focusUnderline } from "../../theme/focus.ts";
import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot = "root" | "step" | "row" | "number" | "summary" | "time" | "details";

// Every Step shares the list's columns, so numbers, summaries and times line
// up however wide the widest of them is.
const columns = { gridColumn: "1 / -1", display: "grid", gridTemplateColumns: "subgrid" } as const;

export const timeline = defineSlotRecipe({
  className: "timeline",
  description: "The Steps of a Run in order, the current one open with its Records.",
  slots: ["root", "step", "row", "number", "summary", "time", "details"],
  base: {
    root: {
      display: "grid",
      // The Step's number, what happened, and when.
      gridTemplateColumns: "auto minmax(0, 1fr) auto",
      columnGap: "2",
      margin: "0",
      padding: "0",
    },
    step: {
      ...columns,
      listStyle: "none",
      borderRadius: "md",
      // A Step a citation leads to stops short of the pane's edge.
      scrollMarginBlock: "4",
    },
    row: {
      ...columns,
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
      // The current Step keeps its fill under the pointer.
      "a&": { "&:not([aria-current=true])": { _hover: { background: "surface.hover" } } },
      "&[aria-current=true]": currentItem,
      _focusVisible: { ...focusUnderline, ...focusTint },
    },
    number: {
      textStyle: "record.12",
      color: "text.muted",
      textAlign: "end",
      fontVariantNumeric: "tabular-nums",
    },
    // Two lines at most, so a long call or message doesn't break up the
    // Steps around it. Assistive technologies still read all of it.
    summary: { minWidth: "0", overflowWrap: "anywhere", lineClamp: "2" },
    time: {
      textStyle: "record.12",
      color: "text.muted",
      textAlign: "end",
      fontVariantNumeric: "tabular-nums",
    },
    details: {
      gridColumn: "1 / -1",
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
      // Framed and open, set apart from the Steps around it. An outline keeps
      // the columns where they are, and forced colors keep it.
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
