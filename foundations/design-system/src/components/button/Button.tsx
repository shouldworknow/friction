import { Button as BaseButton } from "@base-ui/react/button";
import type { ComponentProps, ReactNode } from "react";

import { button } from "../../../styled-system/recipes";
import type { Contract } from "../contract.ts";
import { Icon, type LucideIcon } from "../icon/Icon.tsx";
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
   * every other action.
   */
  tone?: "primary" | "secondary";
  children: ReactNode;
  /** Leads the label, when it helps recognize the action at a glance. */
  icon?: LucideIcon;
  label?: never;
}

// A primary action always has a visible label, which also shows its focus.
interface IconOnly extends Shared {
  tone?: "secondary";
  children?: never;
  /** Stands alone, for familiar actions in a toolbar, such as moving to the next Finding. */
  icon: LucideIcon;
  /**
   * Names the action, since it has no visible label: for assistive
   * technologies, and in a tooltip while it's hovered or focused.
   */
  label: string;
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
  children,
  ...props
}: ButtonProps) {
  const iconOnly = label !== undefined;
  const element = (
    <BaseButton
      {...props}
      aria-label={label}
      // A disabled icon-only button still shows its name on hover and focus.
      focusableWhenDisabled={iconOnly}
      className={button({ tone, size, iconOnly })}
    >
      {icon && <Icon icon={icon} />}
      {children}
    </BaseButton>
  );
  return iconOnly ? <Tooltip label={label}>{element}</Tooltip> : element;
}
