import type { ReactNode } from "react";

import { type EmptySize, View } from "./View.tsx";

export interface ErrorStateProps {
  /**
   * A failure, such as content that couldn't load, which a person can try
   * again, or something that doesn't exist, such as a page, which isn't an
   * error they can fix and stays quiet.
   */
  kind?: "failure" | "notFound";
  /** What failed, such as "Couldn’t load Findings". */
  title: string;
  /** Why, if known, and what a person can do, in a sentence. */
  description?: string;
  /** What a person can do about it, such as a button to try again. */
  action?: ReactNode;
  /**
   * Technical detail for a report, such as the error and a request's
   * identifier. It stays hidden until asked for, and can be copied.
   */
  detail?: string;
  /**
   * A whole page shows a drawing; a panel, such as a table's message, says
   * it in a row. Within a table's message, a panel is the default.
   */
  size?: EmptySize;
}

/**
 * Stands in for a view that couldn't show its content, such as Findings that
 * failed to load, or a page that doesn't exist. It says what failed, what to
 * do, and keeps technical detail at hand.
 *
 * ## When to use
 *
 * - **Failure**, the default, for content that couldn't load, which a person
 *   can try again, such as with a button.
 * - **Not found** for something that doesn't exist, such as a page, which
 *   isn't an error a person can fix. It's quiet, and leads somewhere that
 *   does exist.
 * - As a **page** for a whole view, with a drawing of what happened, or as a
 *   **panel** for part of one, such as a `Table.Message`, in a row.
 * - With `detail` for a report, such as the error and a request's
 *   identifier. It stays hidden until asked for, and can be copied.
 *
 * Say what failed in its title, such as "Couldn’t load Findings", and why,
 * if known, and what a person can do in its description.
 *
 * ## Avoid
 *
 * - A view with nothing in it yet, or nothing left after filtering: use
 *   `Empty`.
 * - Something that went wrong while the view's content still shows, such as
 *   an interrupted Run: use a `Notice`.
 *
 * ## Accessibility
 *
 * - Its drawing and icon are decorative; its title says what failed.
 * - Unlike an error `Notice`, it isn't an alert: announcing it when it
 *   appears is up to the page, with `useAnnounce`.
 * - Its detail sits in a `Disclosure` named "Details", with a button to copy
 *   it named "Copy details".
 */
export function ErrorState({ kind = "failure", size, ...words }: ErrorStateProps) {
  return <View situation={kind} size={size} {...words} />;
}
