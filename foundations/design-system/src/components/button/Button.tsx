import { Button as BaseButton } from "@base-ui/react/button";
import { LoaderCircle } from "lucide-react";
import type { ComponentProps, ReactElement, ReactNode } from "react";

import { button } from "../../../styled-system/recipes";
import type { Contract } from "../contract.ts";
import { useApple } from "../client.ts";
import { Icon, type LucideIcon } from "../icon/Icon.tsx";
import { ariaKeyShortcuts } from "../shortcut/format.ts";
import { Tooltip } from "../tooltip/Tooltip.tsx";

// Without `render`, a button is always a native button.
type BaseProps = Omit<
  Contract<ComponentProps<typeof BaseButton>>,
  "nativeButton" | "focusableWhenDisabled" | "children"
>;

interface Shared extends Omit<BaseProps, "aria-label"> {
  /** Small fits a dense header or toolbar, or follows the words that explain it. */
  size?: "default" | "small";
}

interface Labelled extends Shared {
  /**
   * Primary for the one action that completes a dialog or form, secondary for
   * every other action. Plain for an action within something else, such as a
   * toast's "Undo". Destructive completes a confirmation of something that
   * can't be undone, such as deleting an investigation.
   */
  emphasis?: "primary" | "secondary" | "plain" | "destructive";
  /**
   * Keys that do the same from anywhere, such as "Mod+Enter", shown in a
   * tooltip of their own and announced. The page handles them.
   */
  shortcut?: string | undefined;
  /**
   * Whether the action it started is under way, such as an investigation
   * starting. It turns in place of its icon, ignores clicks and keeps focus;
   * say so in its label too, such as "Starting…".
   */
  pending?: boolean;
  children: ReactNode;
  /** Leads the label, when it helps recognize the action at a glance. */
  icon?: LucideIcon;
  label?: never;
}

// A primary action always has a visible label, which also shows its focus.
interface IconOnly extends Shared {
  /** Plain, the default, in a toolbar or within something else; secondary where it stands alone. */
  emphasis?: "plain" | "secondary";
  pending?: never;
  children?: never;
  /** Stands alone, for familiar actions in a toolbar, such as moving to the next finding. */
  icon: LucideIcon;
  /**
   * Names the action, since it has no visible label: for assistive
   * technologies, and in a tooltip while it's hovered or focused.
   */
  label: string;
  /**
   * Keys that do the same from anywhere, such as "Mod+K" for search, shown in
   * its tooltip and announced. The page handles them.
   */
  shortcut?: string | undefined;
}

export type ButtonProps = Labelled | IconOnly;

/**
 * A button that opens something, such as a menu, popover or dialog, which
 * handles its click: secondary with a label, plain with an icon alone.
 */
export type TriggerProps =
  | Omit<Labelled, "emphasis" | "onClick" | "type">
  | Omit<IconOnly, "emphasis" | "onClick" | "type">;

// An icon alone usually sits in a toolbar, among other things.
const defaultEmphasis = (iconOnly: boolean) => (iconOnly ? "plain" : "secondary");

// An icon alone shows its name in a tooltip, and any button its shortcut.
function withTooltip(element: ReactElement, label?: string, shortcut?: string) {
  if (label === undefined && shortcut === undefined) return element;
  return (
    <Tooltip label={label} shortcut={shortcut}>
      {element}
    </Tooltip>
  );
}

/**
 * An action a person can take, such as starting an investigation.
 *
 * ## When to use
 *
 * - **Secondary**, the default, for actions that stand on their own, such as
 *   in a view's header or a dialog. Views have no primary button.
 * - **Primary** for the one action that completes a dialog or form.
 * - **Plain** for an action within something else, which already shows where
 *   it is, such as a toast's "Undo" or a button inside a field.
 * - **Destructive** in place of the primary button, to confirm something that
 *   can't be undone, such as deleting an investigation.
 * - **An icon alone** for familiar actions in a toolbar, such as moving to the
 *   next finding. Its label shows in a tooltip. It's plain unless it stands
 *   on its own.
 * - **Small** in a dense header or toolbar, and after the words that explain
 *   it, such as an empty state's action, so the words lead. Keep its icon,
 *   which says what it does at a glance.
 *
 * ## Avoid
 *
 * - Leading to another page: use a `Link`, which a person can open in a new tab.
 * - More than one primary button in a dialog or form.
 * - An icon alone for an action people wouldn't recognize from its shape.
 *
 * ## Accessibility
 *
 * - A native button, which Enter and Space press.
 * - Focus underlines its label and tints a button without a fill of its own,
 *   without a ring. Forced colors restore the system's ring.
 * - A button with an icon alone is named by its label, and keeps focus while
 *   disabled, so its name can still be read.
 * - A shortcut is announced with its name.
 * - A pending button keeps focus and is announced as unavailable. Say what's
 *   under way in its label, such as "Starting…".
 */
export function Button({
  emphasis,
  size = "default",
  icon,
  label,
  pending = false,
  disabled,
  shortcut,
  children,
  ...props
}: ButtonProps) {
  const iconOnly = label !== undefined;
  const mac = useApple();
  const element = (
    <BaseButton
      {...props}
      aria-label={label}
      aria-keyshortcuts={shortcut === undefined ? undefined : ariaKeyShortcuts(shortcut, mac)}
      disabled={disabled === true || pending}
      // A disabled icon-only button still shows its name on hover and focus,
      // and a pending one keeps the focus it had when pressed.
      focusableWhenDisabled={iconOnly || pending}
      className={button({
        emphasis: emphasis ?? defaultEmphasis(iconOnly),
        size,
        iconOnly,
        pending,
      })}
    >
      {pending ? <Icon icon={LoaderCircle} /> : icon && <Icon icon={icon} />}
      {children}
    </BaseButton>
  );
  return withTooltip(element, label, shortcut);
}
