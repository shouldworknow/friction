import { defineSlotRecipe } from "@pandacss/dev";

import { focusEdge } from "../../theme/focus.ts";
import type { StrictSlotRecipe } from "../../theme/strict.ts";

type Slot = "root" | "viewport" | "scrollbar" | "thumb";

// How far an edge fades where there's more to see: as far as there is, up to
// a few lines' worth, so it fades in as a person starts to scroll.
const fade = (edge: "start" | "end") =>
  `min(var(--scroll-area-overflow-y-${edge}), token(spacing.6))`;

export const scrollArea = defineSlotRecipe({
  className: "scrollArea",
  description: "Content that scrolls within a popup or a panel, with a thin bar while in use.",
  slots: ["root", "viewport", "scrollbar", "thumb"],
  base: {
    // Takes the height it's given, such as a popup's, and no more: a flex
    // column's share, or else its parent's height. Focused, the region marks
    // its leading edge here, outside the fade, which would fade it too.
    root: {
      display: "flex",
      flexDirection: "column",
      flex: "1",
      minHeight: "0",
      maxHeight: "full",
      "&:has(> :focus-visible)": focusEdge,
    },
    // Its edges fade where there's more above or below, rather than meeting
    // a line, so what scrolls reads as continuing. What's brought into view,
    // such as a highlighted option, stops clear of the fade.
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
    // A thin bar over the content, with no track, shown while a person
    // scrolls or points at it, as in a chat. It's wider than its thumb, to be
    // easier to grab. Hidden, it lets a touch or a click through to what's
    // beneath. It lingers a little once a person stops, unlike a popup,
    // which closes faster than it opens, so it doesn't flicker between
    // scrolls.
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
    // Edged in its own fill, which forced colors paint as text, so it shows there too.
    thumb: {
      width: "full",
      borderRadius: "full",
      background: "border.strong",
      borderWidth: "thin",
      borderStyle: "solid",
      borderColor: "border.strong",
    },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<Slot>);
