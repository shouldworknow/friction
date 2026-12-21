import { Button as BaseButton } from "@base-ui/react/button";
import { LoaderCircle } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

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
  /** Small fits a dense header or toolbar. */
  size?: "default" | "small";
}

interface Labelled extends Shared {
  /**
   * Primary for the one action that completes a dialog or form, secondary for
   * every other action. Destructive completes a confirmation of something
   * that can't be undone, such as deleting an Investigation.
   */
  tone?: "primary" | "secondary" | "destructive";
  shortcut?: never;
  /**
   * Whether the action it started is under way, such as an Investigation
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
  tone?: "secondary";
  pending?: never;
  children?: never;
  /** Stands alone, for familiar actions in a toolbar, such as moving to the next Finding. */
  icon: LucideIcon;
  /**
   * Names the action, since it has no visible label: for assistive
   * technologies, and in a tooltip while it's hovered or focused.
   */
  label: string;
  /**
   * Keys that do the same from anywhere, such as "Mod+]", shown in its
   * tooltip and announced. The page handles them.
   */
  shortcut?: string;
}

export type ButtonProps = Labelled | IconOnly;

/**
 * A secondary button that opens something, such as a menu, popover or
 * dialog, which handles its click.
 */
export type TriggerProps =
  | Omit<Labelled, "tone" | "onClick" | "type">
  | Omit<IconOnly, "tone" | "onClick" | "type">;

/** An action a person can take. Views use secondary buttons; a primary one completes a dialog or form. */
export function Button({
  tone = "secondary",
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
      className={button({ tone, size, iconOnly, pending })}
    >
      {pending ? <Icon icon={LoaderCircle} /> : icon && <Icon icon={icon} />}
      {children}
    </BaseButton>
  );
  return iconOnly ? (
    <Tooltip label={label} shortcut={shortcut}>
      {element}
    </Tooltip>
  ) : (
    element
  );
}
