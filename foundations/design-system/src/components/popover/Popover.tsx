import { Popover as BasePopover } from "@base-ui/react/popover";
import type { ComponentProps, ReactNode } from "react";

import { popover } from "../../../styled-system/recipes";
import { Button, type TriggerProps } from "../button/Button.tsx";

const styles = popover();

export type PopoverRootProps = Pick<
  ComponentProps<typeof BasePopover.Root>,
  "open" | "defaultOpen" | "onOpenChange" | "children"
>;

/** A secondary button that opens the popover. */
export type PopoverTriggerProps = TriggerProps;

export interface PopoverPopupProps {
  /** Names what the popover is about, such as "Baseline". */
  title: string;
  /** Explains it, in a sentence or two. */
  description?: string;
  /** Anything more it shows, such as a few controls. */
  children?: ReactNode;
}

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
 * More about something on the page, beside it, without leaving it: such as
 * what a term means. It opens on a click, keeps the page
 * usable, and closes on Escape or a click elsewhere, returning focus.
 * For a task that needs an answer first, use a Dialog.
 */
export const Popover = { Root, Trigger, Popup };
