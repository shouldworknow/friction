import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { type ComponentProps, type ReactNode, type RefObject, useRef } from "react";

import { cx } from "../../../styled-system/css";
import { dialog, heading } from "../../../styled-system/recipes";
import { Button, type TriggerProps } from "../button/Button.tsx";
import { ShortcutLayer } from "../shortcut/shortcuts.tsx";

const styles = dialog();

export type DialogRootProps = Pick<
  ComponentProps<typeof BaseDialog.Root>,
  "open" | "defaultOpen" | "onOpenChange" | "children"
>;

/** A button that opens the dialog: secondary with a label, or plain with an icon alone. */
export type DialogTriggerProps = TriggerProps;

export interface DialogPopupProps {
  /** Names the task, such as "Compare after a change". */
  title: string;
  /** What will happen, in a sentence or two. */
  description?: string;
  /** The task's content, ending with `Dialog.Actions`. */
  children: ReactNode;
  /**
   * Where focus starts: on the first control, or on the dialog itself where
   * it mostly informs and its first control is a setting a stray key would
   * change.
   */
  initialFocus?: "control" | "dialog";
  /**
   * Completes the task with what its fields hold, by their `name`, when its
   * `Dialog.Submit` is pressed, or Enter in a field. Check the fields here,
   * and pass each that can't be used its `error`, keeping the dialog open.
   */
  onSubmit?: (fields: FormData) => void;
}

export interface DialogSectionProps {
  children: ReactNode;
}

/**
 * A task that needs a person's attention before they return to the page,
 * such as starting a comparison. Build it from its parts: a `Trigger` that
 * opens it, and a `Popup` that names the task, says what will happen and
 * holds the task's content, ending with its `Actions`.
 *
 * ## When to use
 *
 * - A task a person completes, or cancels, before returning to the page,
 *   such as starting a comparison.
 *
 * Ask only for what the task needs, such as which runs to repeat and what
 * changed. End it with its `Actions`: a `Close`, such as "Cancel", then the
 * one primary button that completes the task. That button closes the dialog
 * once its task has started, by controlling `open`. Where it holds fields,
 * make that button a `Submit` and complete the task with `onSubmit`, so
 * Enter in a field completes it too.
 *
 * ## Avoid
 *
 * - Confirming an action before it happens, such as deleting an
 *   investigation: use a `Confirmation`, which a click outside doesn't
 *   dismiss.
 * - Saying more about something on the page, such as what a term means: use
 *   a `Popover`, which keeps the page usable.
 *
 * ## Accessibility
 *
 * - Its title names it and its description describes it.
 * - Focus moves into it, stays there while it's open, and returns to its
 *   trigger when it closes. The rest of the page is hidden from assistive
 *   technologies meanwhile.
 * - The page's shortcuts, such as ⌘K, pause while it's open.
 * - Escape, its `Close`, the close button in its corner or a click outside
 *   closes it. The close button comes last for the keyboard, after the task.
 * - Taller than the window, such as at high zoom, it scrolls from its title
 *   down to its actions.
 */
function Root(props: DialogRootProps) {
  return <BaseDialog.Root {...props} />;
}

/** A button that opens the dialog: secondary with a label, or plain with an icon alone. */
function Trigger(props: DialogTriggerProps) {
  return <BaseDialog.Trigger render={<Button {...props} />} />;
}

function Popup({
  title,
  description,
  children,
  initialFocus = "control",
  onSubmit,
}: DialogPopupProps) {
  return (
    <DialogFrame title={title} description={description} initialFocus={initialFocus}>
      {onSubmit ? (
        // Laid out as the dialog's own parts, as if it weren't there.
        // Fields say why they can't be used in their own errors, rather than
        // the browser's.
        <form
          className={styles.form}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            // Within a form on the page, it's this dialog's alone.
            event.stopPropagation();
            onSubmit(new FormData(event.currentTarget));
          }}
        >
          {children}
        </form>
      ) : (
        children
      )}
    </DialogFrame>
  );
}

interface DialogFrameProps {
  title: string;
  description?: string | undefined;
  children: ReactNode;
  /** What to focus first: the first control, the dialog itself, or an element, such as cancel. */
  initialFocus: "control" | "dialog" | RefObject<HTMLElement | null>;
  /** Whether closing is unavailable, such as while a confirmed action is under way. */
  closeDisabled?: boolean;
}

/**
 * A dialog's frame, shared by `Dialog` and `Confirmation`, whose alert dialog
 * is built from the same parts: its title and description, its content, and
 * the close button in its corner.
 */
export function DialogFrame({
  title,
  description,
  children,
  initialFocus,
  closeDisabled = false,
}: DialogFrameProps) {
  const popup = useRef<HTMLDivElement>(null);
  const focus =
    initialFocus === "control" ? true : initialFocus === "dialog" ? popup : initialFocus;
  return (
    <BaseDialog.Portal>
      <BaseDialog.Backdrop className={styles.backdrop} />
      <BaseDialog.Viewport className={styles.viewport}>
        <BaseDialog.Popup ref={popup} initialFocus={focus} className={styles.popup}>
          <ShortcutLayer>
            <div className={styles.header}>
              <BaseDialog.Title className={cx(heading({ size: "16" }), styles.title)}>
                {title}
              </BaseDialog.Title>
              {description && (
                <BaseDialog.Description className={styles.description}>
                  {description}
                </BaseDialog.Description>
              )}
            </div>
            {children}
            {/* Last, so focus reaches the task before it. */}
            <span className={styles.close}>
              <BaseDialog.Close
                disabled={closeDisabled}
                render={<Button size="small" icon={X} label="Close" />}
              />
            </span>
          </ShortcutLayer>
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

/** Completes a dialog's fields with its `onSubmit`, such as "Start comparison". */
function Submit({ children }: DialogSectionProps) {
  return (
    <Button emphasis="primary" type="submit">
      {children}
    </Button>
  );
}

/**
 * A task that needs a person's attention before they return to the page, such
 * as starting a comparison. `Root` says how to use it.
 */
export const Dialog = { Root, Trigger, Popup, Actions, Close, Submit };
