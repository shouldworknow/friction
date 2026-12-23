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
       * Its content is a list that moves with arrow keys and keeps what's
       * highlighted in view, such as a menu's options: it takes no stop of
       * its own.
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
 * items the arrow keys move through.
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
 * - As a `list`, it takes no stop of its own, for a list that moves with
 *   arrow keys and keeps what's highlighted in view, clear of its fade.
 * - Its bar is for the pointer, and hidden from assistive technologies, which
 *   scroll on their own. Forced colors draw it in the text color.
 */
export function ScrollArea({ children, label }: ScrollAreaProps) {
  return (
    <BaseScrollArea.Root className={styles.root}>
      <BaseScrollArea.Viewport
        className={styles.viewport}
        {...(label === undefined
          ? // No stop of its own, and nothing focusable between a list, such
            // as a menu, and its items.
            {
              render: (props: HTMLProps<HTMLDivElement>) => <div {...props} tabIndex={undefined} />,
            }
          : { role: "region", "aria-label": label })}
      >
        <BaseScrollArea.Content>{children}</BaseScrollArea.Content>
      </BaseScrollArea.Viewport>
      <BaseScrollArea.Scrollbar className={styles.scrollbar}>
        <BaseScrollArea.Thumb className={styles.thumb} />
      </BaseScrollArea.Scrollbar>
    </BaseScrollArea.Root>
  );
}
