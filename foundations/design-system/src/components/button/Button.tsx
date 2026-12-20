import { Button as BaseButton } from "@base-ui/react/button";
import type { ComponentProps, ReactNode } from "react";

import { button } from "../../../styled-system/recipes";
import type { Contract } from "../contract.ts";
import { Icon, type LucideIcon } from "../icon/Icon.tsx";

// Without `render`, a button is always a native button.
type BaseProps = Omit<Contract<ComponentProps<typeof BaseButton>>, "nativeButton" | "children">;

interface Shared extends BaseProps {
  /**
   * Primary for the one action that completes a dialog or form, secondary for
   * every other action.
   */
  tone?: "primary" | "secondary";
  /** Small fits a dense header or toolbar. */
  size?: "default" | "small";
}

interface Labelled extends Shared {
  children: ReactNode;
  /** Leads the label, when it helps recognize the action at a glance. */
  icon?: LucideIcon;
}

interface IconOnly extends Shared {
  children?: never;
  /** Stands alone, for familiar actions such as moving to the next Finding. */
  icon: LucideIcon;
  /** Names the action, since it has no visible label. */
  "aria-label": string;
}

export type ButtonProps = Labelled | IconOnly;

/** An action a person can take. Views use secondary buttons; a primary one completes a dialog or form. */
export function Button({
  tone = "secondary",
  size = "default",
  icon,
  children,
  ...props
}: ButtonProps) {
  const iconOnly = children === undefined;
  return (
    <BaseButton {...props} className={button({ tone, size, iconOnly })}>
      {icon && <Icon icon={icon} />}
      {children}
    </BaseButton>
  );
}
