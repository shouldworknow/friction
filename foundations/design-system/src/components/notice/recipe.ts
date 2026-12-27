import { defineStrictSlotRecipe } from "../../theme/strict.ts";

export const notice = defineStrictSlotRecipe({
  className: "notice",
  description: "Tells a person something about the page or what they did, and what they can do.",
  slots: ["root", "icon", "body", "content", "title", "description", "action"],
  base: {
    root: {
      display: "flex",
      alignItems: "flex-start",
      gap: "3",
      paddingBlock: "3",
      paddingInline: "4",
      borderWidth: "thin",
      borderStyle: "solid",
      borderRadius: "lg",
      textStyle: "interface.14",
      color: "text.default",
    },
    icon: { display: "flex", alignItems: "center", height: "line" },
    // The action moves below the words once there isn't room for both.
    body: { display: "flex", flexWrap: "wrap", gap: "3", flex: "1", minWidth: "0" },
    content: {
      display: "flex",
      flexDirection: "column",
      gap: "1",
      flexGrow: "1",
      flexBasis: "1/2",
      minWidth: "0",
    },
    title: { textStyle: "label.14" },
    description: { color: "text.muted" },
    action: { display: "flex", gap: "2", flexShrink: "0", alignSelf: "center" },
  },
  variants: {
    tone: {
      neutral: {
        root: { background: "surface.sunken", borderColor: "border.default" },
        icon: { color: "text.muted" },
      },
      success: {
        root: { background: "success.surface", borderColor: "success.border" },
        icon: { color: "success.text" },
      },
      warning: {
        root: { background: "warning.surface", borderColor: "warning.border" },
        icon: { color: "warning.text" },
      },
      error: {
        root: { background: "error.surface", borderColor: "error.border" },
        icon: { color: "error.text" },
      },
    },
  },
  defaultVariants: { tone: "neutral" as const },
});
