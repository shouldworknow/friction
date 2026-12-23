import { AlertDialog } from "@base-ui/react/alert-dialog";
import { type ReactNode, useEffect, useRef } from "react";

import { dialog, heading } from "../../../styled-system/recipes";
import { Button } from "../button/Button.tsx";
import { ShortcutLayer } from "../shortcut/ShortcutProvider.tsx";

const styles = dialog();

export interface ConfirmationProps {
  /** Whether it's open, such as after choosing "Delete" from a menu. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The question, such as "Delete this investigation?" */
  title: string;
  /** What follows, such as what else goes with it and that it can't be undone. */
  description: string;
  /** Names the action, such as "Delete investigation", and "Deleting…" while pending. */
  confirm: string;
  /** Starts the action. The confirmation stays open until `open` turns false, even for a quick one. */
  onConfirm: () => void;
  /** Destructive for what can't be undone, the default; primary otherwise. */
  tone?: "destructive" | "primary";
  /**
   * Whether the action is under way. It stays open meanwhile, since the
   * action can no longer be cancelled; close it once the action is done.
   */
  pending?: boolean;
  /** Names declining, when "Cancel" would be unclear, such as "Keep editing". */
  cancel?: string;
  /** Says what went wrong, such as a Notice, when the action failed. */
  children?: ReactNode;
}

/**
 * Asks a person to confirm an action before it happens, such as deleting an
 * investigation.
 *
 * ## When to use
 *
 * - **Destructive**, the default, before an action that can't be undone, such
 *   as deleting an investigation, opened from where it's offered, such as a
 *   menu.
 * - **Primary** before any other action that needs a decision first.
 *
 * Ask in its title, such as "Delete this investigation?", and say what
 * follows in its description, such as what else goes with it and that it
 * can't be undone. Name the action, such as "Delete investigation". While the
 * action is under way, it's pending and says so, such as "Deleting…", and
 * it stays open until `open` turns false. When the action fails, say why
 * inside it, such as in a `Notice`, so a person can try again.
 *
 * ## Avoid
 *
 * - A task that needs more than a decision, such as choosing what to compare:
 *   use a `Dialog`.
 * - Confirming something that can be undone: offer to undo it in a toast,
 *   with `useToast`.
 *
 * ## Accessibility
 *
 * - An alert dialog, named by its title and described by its description.
 * - Focus starts on cancel, so a hurried Enter is harmless, and returns to
 *   what opened it when it closes.
 * - Escape and its cancel action close it. Unlike a dialog, a click outside
 *   doesn't, since it asks for a decision.
 * - The page's shortcuts, such as ⌘K, pause while it's open.
 * - While the action is under way, focus moves to it, since cancel is then
 *   disabled, and it's announced as unavailable. Escape no longer closes it.
 */
export function Confirmation({
  open,
  onOpenChange,
  title,
  description,
  confirm,
  onConfirm,
  tone = "destructive",
  pending = false,
  cancel = "Cancel",
  children,
}: ConfirmationProps) {
  const cancelButton = useRef<HTMLButtonElement>(null);
  const confirmButton = useRef<HTMLButtonElement>(null);
  // Some browsers leave focus where it was when a button is clicked, so it
  // could be on cancel, which turns disabled, dropping focus from the dialog.
  useEffect(() => {
    if (pending) confirmButton.current?.focus();
  }, [pending]);
  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!pending) onOpenChange(next);
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className={styles.backdrop} />
        <AlertDialog.Viewport className={styles.viewport}>
          <AlertDialog.Popup initialFocus={cancelButton} className={styles.popup}>
            <ShortcutLayer>
              <div className={styles.header}>
                <AlertDialog.Title className={heading({ size: "16" })}>{title}</AlertDialog.Title>
                <AlertDialog.Description className={styles.description}>
                  {description}
                </AlertDialog.Description>
              </div>
              {children}
              <div className={styles.actions}>
                <AlertDialog.Close
                  ref={cancelButton}
                  disabled={pending}
                  render={<Button>{cancel}</Button>}
                />
                <Button ref={confirmButton} tone={tone} pending={pending} onClick={onConfirm}>
                  {confirm}
                </Button>
              </div>
            </ShortcutLayer>
          </AlertDialog.Popup>
        </AlertDialog.Viewport>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
