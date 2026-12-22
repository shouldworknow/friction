import type { ReactNode } from "react";

import type { LucideIcon } from "../icon/Icon.tsx";
import type { Situation } from "./Drawing.tsx";
import { type EmptyLayout, View } from "./View.tsx";

export interface EmptyProps {
  /**
   * Nothing yet, the default, for a view of things no one has made yet, or
   * no results, for a filtered view with nothing left.
   */
  kind?: Extract<Situation, "nothingYet" | "noResults">;
  /** What isn't there, such as "No Findings yet". */
  title: string;
  /** Why, or what will fill it, in a sentence. */
  description?: string;
  /**
   * What the view would show, such as a Finding's icon. Only a page with
   * nothing yet draws it.
   */
  icon?: LucideIcon;
  /** The one action that fills it, if a person can take one, such as a small `Button`. */
  action?: ReactNode;
  /**
   * A page, for a whole view, shows a drawing; inline, for part of one, such
   * as a pane, says it in a row. Within a table's message, inline is the
   * default.
   */
  layout?: EmptyLayout;
}

/**
 * Stands in for a view with nothing to show, such as Findings before any Run
 * has finished, or Findings filtered until none are left. It says so quietly,
 * why, and what fills it.
 *
 * ## When to use
 *
 * - **Nothing yet**, the default, for a view before there's anything in it.
 *   Offer the one action that fills it, where a person can, such as starting
 *   an Investigation, and draw the view's icon, such as a Finding's.
 * - **No results** for a filtered view with nothing left. Offer to clear the
 *   filters, which stay in view above it.
 * - As a **page** for a whole view, with a drawing of its situation, or
 *   **inline** for part of one, such as a `Table.Message`, a pane or a tab's
 *   panel, in a row.
 *
 * Say what isn't there in its title, such as "No Findings yet" or "No
 * Findings match your filters", and why, or what will fill it, in its
 * description. Add to the title rather than repeat it.
 *
 * Give its action as a small secondary `Button` with an icon, such as "Start
 * an Investigation" with a plus, so its words lead and the icon says what the
 * action does at a glance.
 *
 * ## Avoid
 *
 * - Content that failed to load, or a page that doesn't exist: use
 *   `ErrorState`.
 * - Content that is still loading: use `Loading`.
 * - Telling a person something about a view that has content: use a
 *   `Notice`.
 *
 * ## Accessibility
 *
 * - Its drawing is decorative, so assistive technologies skip it.
 * - Its title is text, not a heading, so the page's outline stays the same.
 * - It isn't announced when it appears, such as after a filter changes:
 *   announcing it is up to the page, with `useAnnounce`.
 * - Its action goes away with it, such as clearing the filters, so move focus
 *   somewhere that stays: after clearing, the `FilterBar`'s menu that adds
 *   filters, where its own Clear filters leaves it.
 */
export function Empty({ kind = "nothingYet", icon, layout, ...words }: EmptyProps) {
  return <View situation={kind} icon={icon} layout={layout} {...words} />;
}
