import { defineSlotRecipe } from "@pandacss/dev";

import { currentItem } from "../../theme/current.ts";
import { focusTint, focusUnderline } from "../../theme/focus.ts";
import type { StrictSlotRecipe } from "../../theme/strict.ts";

export const recurrence = defineSlotRecipe({
  className: "recurrence",
  description: "Which Runs show something, such as a Finding, and how many.",
  slots: ["root", "runs", "count"],
  base: {
    // The squares take the text color, which forced colors replace: an SVG's own color they keep.
    root: {
      display: "inline-flex",
      alignItems: "center",
      gap: "2",
      color: "text.muted",
      whiteSpace: "nowrap",
    },
    runs: { flexShrink: "0" },
    count: { fontWeight: "medium", color: "text.default" },
  },
  variants: {
    // Its squares and count become cells of the grid around it.
    aligned: { true: { root: { display: "contents" } } },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<"root" | "runs" | "count">);

type FactsSlot = "root" | "fact" | "figure";

export const findingFacts = defineSlotRecipe({
  className: "findingFacts",
  description: "How widespread a Finding is and how strong its Evidence, side by side.",
  slots: ["root", "fact", "figure"],
  base: {
    root: {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      rowGap: "1",
      margin: "0",
      padding: "0",
      listStyle: "none",
      color: "text.muted",
      fontVariantNumeric: "tabular-nums",
    },
    // Facts sit apart on dividers, so none reads as part of another.
    fact: {
      display: "inline-flex",
      alignItems: "center",
      "& + &": {
        borderInlineStartWidth: "thin",
        borderInlineStartStyle: "solid",
        borderInlineStartColor: "border.default",
      },
    },
    figure: { fontWeight: "medium", color: "text.default" },
  },
  variants: {
    size: {
      // Beneath a Finding's title.
      regular: {
        root: { textStyle: "interface.13", columnGap: "3" },
        fact: { "& + &": { paddingInlineStart: "3" } },
      },
      // In a list of Findings.
      compact: {
        root: { textStyle: "interface.12", columnGap: "2" },
        fact: { "& + &": { paddingInlineStart: "2" } },
      },
    },
  },
  defaultVariants: { size: "regular" as const },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<FactsSlot>);

type FindingSlot = "root" | "header" | "eyebrow" | "section" | "label";

export const finding = defineSlotRecipe({
  className: "finding",
  description:
    "A Finding that stands on its own: what happened, why it matters and what might help.",
  slots: ["root", "header", "eyebrow", "section", "label"],
  base: {
    root: { display: "flex", flexDirection: "column", gap: "8" },
    header: { display: "flex", flexDirection: "column", gap: "3" },
    eyebrow: { textStyle: "interface.12", color: "text.muted" },
    section: { display: "flex", flexDirection: "column", gap: "2" },
    // Names a section quietly, as an Interpretation's heading does.
    label: { margin: "0", textStyle: "interface.12", fontWeight: "medium", color: "text.muted" },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<FindingSlot>);

type ListSlot = "root" | "item" | "link" | "title";

export const findingList = defineSlotRecipe({
  className: "findingList",
  description: "Findings in order of importance, each with how widespread it is.",
  slots: ["root", "item", "link", "title"],
  base: {
    root: { display: "flex", flexDirection: "column", gap: "1", margin: "0", padding: "0" },
    item: { listStyle: "none" },
    link: {
      display: "flex",
      flexDirection: "column",
      gap: "1",
      paddingBlock: "2",
      paddingInline: "3",
      borderRadius: "sm",
      color: "text.default",
      textDecorationLine: "none",
      transitionProperty: "background-color",
      transitionDuration: "fast",
      transitionTimingFunction: "standard",
      _hover: { background: "surface.hover" },
      "&[aria-current=page]": currentItem,
      _focusVisible: { ...focusUnderline, ...focusTint },
    },
    title: { textStyle: "interface.14", fontWeight: "medium" },
  },
  staticCss: ["*"],
} satisfies StrictSlotRecipe<ListSlot>);
