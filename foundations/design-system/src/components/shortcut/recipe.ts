import { defineStrictSlotRecipe } from "../../theme/strict.ts";

export const shortcut = defineStrictSlotRecipe({
  className: "shortcut",
  description: "A keyboard shortcut's keys, such as ⌘K, plain beside what they do.",
  slots: ["root", "keys", "key", "spoken"],
  base: {
    root: { display: "inline-flex", verticalAlign: "middle" },
    keys: {
      display: "inline-flex",
      alignItems: "stretch",
      gap: "1",
      whiteSpace: "nowrap",
      color: "text.muted",
    },
    key: {
      display: "inline-flex",
      alignItems: "center",
      textStyle: "label.12",
      "&[data-mirrored] > svg": { transform: "scaleX(-1)" },
    },
    spoken: { srOnly: true },
  },
  variants: {
    capped: {
      true: {
        keys: {
          height: "5",
          paddingInline: "1",
          background: "surface.sunken",
          borderWidth: "thin",
          borderStyle: "solid",
          borderColor: "border.default",
          borderRadius: "sm",
        },
        key: { fontWeight: "medium" },
      },
    },
  },
});
