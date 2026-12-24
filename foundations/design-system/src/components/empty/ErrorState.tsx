import type { ReactNode } from "react";

import type { Situation } from "./Drawing.tsx";
import type { EmptyLayout } from "./layout.ts";
import { View } from "./View.tsx";

export interface ErrorStateProps {
  /**
   * A failure, such as content that couldn't load, which a person can try
   * again, or something that doesn't exist, such as a page, which isn't an
   * error they can fix and stays quiet.
   */
  kind?: Extract<Situation, "failure" | "notFound">;
  /** What failed, such as "Couldn’t load findings". */
  title: string;
  /** Why, if known, and what a person can do, in a sentence. */
  description?: string;
  /** What a person can do about it, such as a small `Button` to try again. */
  action?: ReactNode;
  /**
   * Technical detail for a report, such as the error and a request's
   * identifier. It stays hidden until asked for, from a button beside the
   * action, and can be copied.
   */
  detail?: string;
  /**
   * A page, for a whole view, says it in a block; inline, for part of one,
   * such as a pane, says it in a row. Within a table's message, inline is the
   * default.
   */
  layout?: EmptyLayout;
}

/**
 * Stands in for a view that couldn't show its content, such as findings that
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
 * - As a **page** for a whole view, or **inline** for part of one, such as a
 *   `Table.Message`, a pane or a tab's panel, in a row. On a page, something
 *   not found draws its scene; a failure says what failed in words, with the
 *   error's icon beside its title.
 * - With `detail` for a report, such as the error and a request's
 *   identifier. It stays hidden until asked for, from a button beside its
 *   action, and opens beneath in a quiet panel, where it can be copied.
 *
 * Say what failed in its title, such as "Couldn’t load findings", and why,
 * if known, and what a person can do in its description. Give its action as
 * a small secondary `Button` with an icon, such as "Try again", so its words
 * lead.
 *
 * ## Avoid
 *
 * - A view with nothing in it yet, or nothing left after filtering: use
 *   `Empty`.
 * - Something that went wrong while the view's content still shows, such as
 *   an interrupted run: use a `Notice`.
 *
 * ## Accessibility
 *
 * - Its scene and icon are decorative; its title says what failed.
 * - Unlike an error `Notice`, it isn't an alert: announcing it when it
 *   appears is up to the page, with `useAnnounce`.
 * - Its title isn't a heading. A whole page that wasn't found still needs
 *   one, such as its `PageHeader`'s, for a person who moves by headings.
 * - Its detail opens from a button named "Details", which says whether it's
 *   shown, with a button to copy it named "Copy details". In browsers that
 *   support it, find-in-page reaches it too, and shows it.
 */
export function ErrorState({ kind = "failure", layout, ...words }: ErrorStateProps) {
  const scene = kind === "notFound" ? "notFound" : undefined;
  return <View situation={kind} layout={layout} scene={scene} {...words} />;
}
