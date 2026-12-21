import { Popover as BasePopover } from "@base-ui/react/popover";
import type { ComponentProps, ReactNode } from "react";

import { popover } from "../../../styled-system/recipes";
import { Button, type ButtonProps } from "../button/Button.tsx";

const styles = popover();

export type PopoverRootProps = Pick<
  ComponentProps<typeof BasePopover.Root>,
  "open" | "defaultOpen" | "onOpenChange" | "children"
>;

/** A secondary button that opens the popover. */
export type PopoverTriggerProps = ButtonProps extends infer Props
  ? Props extends unknown
    ? Omit<Props, "tone" | "onClick" | "type">
    : never
  : never;

export interface PopoverPopupProps {
  /** Names what the popover is about, such as "How strong is this Evidence?". */
  title: string;
  /** Anything more it shows, such as an explanation or a few controls. */
  children: ReactNode;
}

function Root(props: PopoverRootProps) {
  return <BasePopover.Root {...props} />;
}

function Trigger(props: PopoverTriggerProps) {
  return <BasePopover.Trigger render={<Button {...props} />} />;
}

function Popup({ title, children }: PopoverPopupProps) {
  return (
    <BasePopover.Portal>
      <BasePopover.Positioner side="bottom" align="start" sideOffset={4}>
        <BasePopover.Popup className={styles.popup}>
          <BasePopover.Title className={styles.title}>{title}</BasePopover.Title>
          <div className={styles.description}>{children}</div>
        </BasePopover.Popup>
      </BasePopover.Positioner>
    </BasePopover.Portal>
  );
}

/**
 * More about something on the page, beside it, without leaving it: such as
 * what a strength of Evidence means. It opens on a click, keeps the page
 * usable, and closes on Escape or a click elsewhere, returning focus.
 * For a task that needs an answer first, use a Dialog.
 */
export const Popover = { Root, Trigger, Popup };
