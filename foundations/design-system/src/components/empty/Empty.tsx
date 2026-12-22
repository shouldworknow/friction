import type { ReactNode } from "react";

import type { LucideIcon } from "../icon/Icon.tsx";
import { type EmptySize, View } from "./View.tsx";

export interface EmptyProps {
  /**
   * Nothing yet, the default, for a view of things no one has made yet, or
   * no results, for a filtered view with nothing left.
   */
  kind?: "nothingYet" | "noResults";
  /** What isn't there, such as "No Findings yet". */
  title: string;
  /** Why, or what will fill it, in a sentence. */
  description?: string;
  /** What the view would show, such as a Finding's icon, drawn on a whole page. */
  icon?: LucideIcon;
  /** The one action that fills it, if a person can take one, such as a Button. */
  action?: ReactNode;
  /**
   * A whole page shows a drawing; a panel, such as a table's message, says
   * it in a row. Within a table's message, a panel is the default.
   */
  size?: EmptySize;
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
 * - As a **page** for a whole view, with a drawing of its situation, or as a
 *   **panel** for part of one, such as a `Table.Message`, in a row.
 *
 * Say what isn't there in its title, such as "No Findings yet" or "No
 * Findings match your filters", and why, or what will fill it, in its
 * description. Add to the title rather than repeat it.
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
 */
export function Empty({ kind = "nothingYet", icon, size, ...words }: EmptyProps) {
  return <View situation={kind} icon={icon} size={size} {...words} />;
}
