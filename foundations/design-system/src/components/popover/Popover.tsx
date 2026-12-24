import { Popover as BasePopover } from "@base-ui/react/popover";
import type { ComponentProps, ReactNode } from "react";

import { popover } from "../../../styled-system/recipes";
import { Button, type TriggerProps } from "../button/Button.tsx";

const styles = popover();

export type PopoverRootProps = Pick<
  ComponentProps<typeof BasePopover.Root>,
  "open" | "defaultOpen" | "onOpenChange" | "children"
>;

/** A button that opens the popover: secondary with a label, or plain with an icon alone. */
export type PopoverTriggerProps = TriggerProps;

export interface PopoverPopupProps {
  /** Names what the popover is about, such as "Baseline". */
  title: string;
  /** Explains it, in a sentence or two. */
  description?: string;
  /** Anything more it shows, such as a few controls. */
  children?: ReactNode;
}

/**
 * More about something on the page, beside it, without leaving it, such as
 * what a term means. Build it from its parts: a `Trigger` that opens it, and
 * a `Popup` that names what it's about and explains it.
 *
 * ## When to use
 *
 * - Explaining something on the page, such as what a term means, from a
 *   button beside it.
 * - Showing a little more about something, such as a few controls, while the
 *   page stays usable.
 *
 * ## Avoid
 *
 * - A task that needs an answer before a person returns to the page: use a
 *   `Dialog`.
 * - Actions, choices or places to go: use a `Menu`.
 *
 * ## Accessibility
 *
 * - It opens on a click, or from the keyboard with Enter on its trigger.
 * - A dialog, named by its title and described by its description. Focus
 *   moves into it; focused itself, it marks its leading edge, or shows a ring
 *   with forced colors.
 * - It keeps the page usable. Escape closes it and returns focus to its
 *   trigger, and a click elsewhere closes it too.
 */
function Root(props: PopoverRootProps) {
  return <BasePopover.Root {...props} />;
}

function Trigger(props: PopoverTriggerProps) {
  return <BasePopover.Trigger render={<Button {...props} />} />;
}

function Popup({ title, description, children }: PopoverPopupProps) {
  return (
    <BasePopover.Portal>
      <BasePopover.Positioner
        side="bottom"
        align="start"
        sideOffset={4}
        className={styles.positioner}
      >
        <BasePopover.Popup className={styles.popup}>
          <BasePopover.Title className={styles.title}>{title}</BasePopover.Title>
          {description && (
            <BasePopover.Description className={styles.description}>
              {description}
            </BasePopover.Description>
          )}
          {children}
        </BasePopover.Popup>
      </BasePopover.Positioner>
    </BasePopover.Portal>
  );
}

/**
 * More about something on the page, beside it, without leaving it, such as
 * what a term means. `Root` says how to use it.
 */
export const Popover = { Root, Trigger, Popup };
