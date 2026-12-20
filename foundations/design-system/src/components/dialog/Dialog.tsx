import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import type { ComponentProps, ReactNode } from "react";

import { dialog, heading } from "../../../styled-system/recipes";
import { Button } from "../button/Button.tsx";
import type { LucideIcon } from "../icon/Icon.tsx";

const styles = dialog();

export type DialogRootProps = Pick<
  ComponentProps<typeof BaseDialog.Root>,
  "open" | "defaultOpen" | "onOpenChange" | "children"
>;

export interface DialogTriggerProps {
  /** Leads the label, when it helps recognize the action at a glance. */
  icon?: LucideIcon;
  children: ReactNode;
}

export interface DialogPopupProps {
  /** Names the task, such as "Compare after a Change". */
  title: string;
  /** What will happen, in a sentence or two. */
  description?: string;
  /** The task's content, ending with `Dialog.Actions`. */
  children: ReactNode;
}

export interface DialogSectionProps {
  children: ReactNode;
}

function Root(props: DialogRootProps) {
  return <BaseDialog.Root {...props} />;
}

/** A secondary button that opens the dialog. */
function Trigger(props: DialogTriggerProps) {
  return <BaseDialog.Trigger render={<Button {...props} />} />;
}

function Popup({ title, description, children }: DialogPopupProps) {
  return (
    <BaseDialog.Portal>
      <BaseDialog.Backdrop className={styles.backdrop} />
      <BaseDialog.Viewport className={styles.viewport}>
        <BaseDialog.Popup className={styles.popup}>
          <div className={styles.header}>
            <BaseDialog.Title className={heading({ size: "16" })}>{title}</BaseDialog.Title>
            {description && (
              <BaseDialog.Description className={styles.description}>
                {description}
              </BaseDialog.Description>
            )}
          </div>
          {children}
        </BaseDialog.Popup>
      </BaseDialog.Viewport>
    </BaseDialog.Portal>
  );
}

/**
 * The dialog's actions: closing it, then the primary action that completes
 * it. The primary action closes the dialog once its task has started, by
 * controlling the root's `open`.
 */
function Actions({ children }: DialogSectionProps) {
  return <div className={styles.actions}>{children}</div>;
}

/** Closes the dialog without completing it, such as "Cancel". */
function Close({ children }: DialogSectionProps) {
  return <BaseDialog.Close render={<Button>{children}</Button>} />;
}

/**
 * A task that needs a person's attention before they return to the page, such
 * as starting a Comparison. Focus moves into the dialog and returns when it
 * closes; Escape or a click outside closes it.
 */
export const Dialog = { Root, Trigger, Popup, Actions, Close };
