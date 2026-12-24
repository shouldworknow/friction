import { ScrollArea as BaseScrollArea } from "@base-ui/react/scroll-area";
import type { HTMLProps, ReactNode } from "react";

import { scrollArea } from "../../../styled-system/recipes";

const styles = scrollArea();

export type ScrollAreaProps = { children: ReactNode } & (
  | {
      /**
       * Names what scrolls, such as "Run 2's steps", for a person who reaches
       * it with the keyboard to scroll it.
       */
      label: string;
      list?: never;
    }
  | {
      label?: never;
      /**
       * Its content is a list of items that keep themselves in view as a
       * person moves through them, such as a menu's options or a sidebar's
       * links: it takes no stop of its own.
       */
      list: true;
    }
);

/**
 * Content that scrolls within a popup or a panel, such as a long list of
 * options. Its edges fade where there's more above or below, and a thin bar
 * shows where a person is while they scroll or point at it.
 *
 * ## When to use
 *
 * - A list within a popup, such as a menu's options, or content within a
 *   panel, such as a pane's. It takes the height it's given and grows with
 *   its content up to it.
 *
 * Give it a `label` that names what scrolls, unless it's a `list` whose
 * items keep themselves in view as focus or a highlight moves through them.
 *
 * ## Avoid
 *
 * - The page itself, or a dialog taller than the window: they scroll as a
 *   page, with the system's scrollbar.
 * - A popover's few lines, which fit beside what they describe.
 * - Content that's wider than its space, such as a table: it scrolls
 *   sideways on its own.
 *
 * ## Accessibility
 *
 * - With a `label`, a region a person can reach with Tab, while there's more
 *   to see, and scroll with the arrow keys; focused, it marks its leading
 *   edge, or shows a ring with forced colors.
 * - As a `list`, it takes no stop of its own, for a list whose items keep
 *   themselves in view, clear of its fade, as focus or a highlight moves
 *   through them.
 * - Its bar is for the pointer, and hidden from assistive technologies, which
 *   scroll on their own. Forced colors draw it in the text color.
 */
export function ScrollArea({ children, label }: ScrollAreaProps) {
  return (
    <LandmarkScrollArea viewport={label === undefined ? "list" : { role: "region", label }}>
      {children}
    </LandmarkScrollArea>
  );
}

interface LandmarkScrollAreaProps {
  children: ReactNode;
  /**
   * A list's, with no stop of its own, or a landmark a keyboard reaches to
   * scroll, such as the shell's pane, which is complementary.
   */
  viewport: "list" | { role: "region" | "complementary"; label: string };
}

/** A scroll area whose viewport can be a landmark other than a region, for the shell's pane. */
export function LandmarkScrollArea({ children, viewport }: LandmarkScrollAreaProps) {
  return (
    <BaseScrollArea.Root className={styles.root}>
      <BaseScrollArea.Viewport
        className={styles.viewport}
        {...(viewport === "list"
          ? // No stop of its own, and nothing focusable between a list, such
            // as a menu, and its items.
            {
              render: (props: HTMLProps<HTMLDivElement>) => <div {...props} tabIndex={undefined} />,
            }
          : { role: viewport.role, "aria-label": viewport.label })}
      >
        {/* As wide as the viewport, rather than its content, so content wider
            than it, such as a table, scrolls sideways on its own. */}
        <BaseScrollArea.Content style={{ minWidth: 0 }}>{children}</BaseScrollArea.Content>
      </BaseScrollArea.Viewport>
      <BaseScrollArea.Scrollbar className={styles.scrollbar}>
        <BaseScrollArea.Thumb className={styles.thumb} />
      </BaseScrollArea.Scrollbar>
    </BaseScrollArea.Root>
  );
}
