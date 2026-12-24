import { Tooltip as BaseTooltip } from "@base-ui/react/tooltip";
import type { ReactElement, ReactNode } from "react";

import { tooltip } from "../../../styled-system/recipes";
import { Shortcut } from "../shortcut/Shortcut.tsx";

const styles = tooltip();

// How long the pointer rests on a control before its tooltip opens.
const delay = 400;

export interface TooltipProps {
  /**
   * The control's name, which it also carries for assistive technologies.
   * Without one, where its name is shown already, it shows the shortcut alone.
   */
  label?: string | undefined;
  /** Keys that do the same, such as "Mod+K", which the control carries too, in `aria-keyshortcuts`. */
  shortcut?: string | undefined;
  /** The control, which receives the trigger's props. */
  children: ReactElement;
  /** Where it shows: beneath the control, or beside it, such as from a rail. */
  side?: "bottom" | "inline-end";
  /** Whether it stays hidden, such as while the control's name shows beside it. */
  disabled?: boolean;
}

/**
 * Shows a control's full name while it's hovered or focused, such as an
 * icon-only button's or a citation's. Only components use it, and they carry
 * the name themselves too, so it never lives in a tooltip alone.
 */
export function Tooltip({
  label,
  shortcut,
  children,
  side = "bottom",
  disabled = false,
}: TooltipProps) {
  return (
    <BaseTooltip.Root disabled={disabled}>
      <BaseTooltip.Trigger delay={delay} render={children} />
      <BaseTooltip.Portal>
        <BaseTooltip.Positioner side={side} sideOffset={6} className={styles.positioner}>
          {/* Assistive technologies read the label on the control itself. */}
          <BaseTooltip.Popup aria-hidden="true" className={styles.popup}>
            {label}
            {shortcut && <Shortcut keys={shortcut} decorative />}
          </BaseTooltip.Popup>
        </BaseTooltip.Positioner>
      </BaseTooltip.Portal>
    </BaseTooltip.Root>
  );
}

/**
 * Groups the tooltips of a screen, so moving from one control to the next,
 * such as moving to the previous or next finding, shows its tooltip without waiting again.
 */
export function TooltipGroup({ children }: { children: ReactNode }) {
  return <BaseTooltip.Provider delay={delay}>{children}</BaseTooltip.Provider>;
}
