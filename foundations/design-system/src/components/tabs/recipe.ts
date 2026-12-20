import { defineSlotRecipe } from "@pandacss/dev";

export const tabs = defineSlotRecipe({
  className: "tabs",
  description: "Views of related content, one at a time.",
  slots: ["root", "list", "tab"],
  base: {
    root: { display: "flex", flexDirection: "column", gap: "4" },
    list: {
      display: "flex",
      gap: "4",
      borderBlockEndWidth: "thin",
      borderBlockEndStyle: "solid",
      borderBlockEndColor: "border.default",
    },
    tab: {
      display: "inline-flex",
      alignItems: "center",
      height: "10",
      textStyle: "interface.14",
      fontWeight: "medium",
      color: "text.muted",
      background: "transparent",
      // The active tab's underline sits on the list's border.
      borderBlockEndWidth: "focus",
      borderBlockEndStyle: "solid",
      borderBlockEndColor: "transparent",
      cursor: "pointer",
      transitionProperty: "color, border-color",
      transitionDuration: "fast",
      transitionTimingFunction: "standard",
      "&:hover:not([data-disabled])": { color: "text.default" },
      _selected: { color: "text.default", borderBlockEndColor: "accent.solid" },
      _disabled: { cursor: "not-allowed", color: "text.muted" },
    },
  },
  staticCss: ["*"],
});
