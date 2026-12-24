import { focusEdge } from "../../theme/focus.ts";
import { defineStrictSlotRecipe } from "../../theme/strict.ts";

const fade = (edge: "start" | "end") =>
  `min(var(--scroll-area-overflow-y-${edge}), token(spacing.6))`;

export const scrollArea = defineStrictSlotRecipe({
  className: "scrollArea",
  description: "Content that scrolls within a popup or a panel, with a thin bar while in use.",
  slots: ["root", "viewport", "scrollbar", "thumb"],
  base: {
    root: {
      display: "flex",
      flexDirection: "column",
      flex: "1",
      minHeight: "0",
      maxHeight: "full",
      // Not on the viewport, whose mask would fade it.
      "&:has(> :focus-visible)": focusEdge,
    },
    viewport: {
      flex: "1",
      minHeight: "0",
      overscrollBehavior: "contain",
      scrollPaddingBlock: "6",
      // Only while there's more to see: a mask paints what it covers apart.
      "&[data-has-overflow-y]": {
        maskImage: `linear-gradient(to bottom, transparent, black ${fade("start")}, black calc(100% - ${fade("end")}), transparent)`,
      },
      outlineStyle: "none",
    },
    scrollbar: {
      display: "flex",
      width: "scrollbarWidth",
      paddingBlock: "1",
      paddingInline: "scrollbarInset",
      opacity: "hidden",
      pointerEvents: "none",
      transitionProperty: "opacity",
      transitionDuration: "normal",
      transitionTimingFunction: "standard",
      "&[data-hovering], &[data-scrolling]": {
        opacity: "opaque",
        pointerEvents: "auto",
        transitionDuration: "fast",
      },
    },
    // Forced colors drop its fill but paint its edge.
    thumb: {
      width: "full",
      borderRadius: "full",
      background: "border.strong",
      borderWidth: "thin",
      borderStyle: "solid",
      borderColor: "border.strong",
    },
  },
});
