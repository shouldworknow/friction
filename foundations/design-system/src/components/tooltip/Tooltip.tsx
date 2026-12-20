import { Tooltip as BaseTooltip } from "@base-ui/react/tooltip";
import type { ReactElement } from "react";

import { tooltip } from "../../../styled-system/recipes";

const styles = tooltip();

export interface TooltipProps {
  /** The control's name, which it also carries for assistive technologies. */
  label: string;
  /** The control, which receives the trigger's props. */
  children: ReactElement;
}

/**
 * Shows an icon-only control's name while it's hovered or focused. Only Button
 * uses it, so the name never lives in a tooltip alone.
 */
export function Tooltip({ label, children }: TooltipProps) {
  return (
    <BaseTooltip.Root>
      <BaseTooltip.Trigger delay={400} render={children} />
      <BaseTooltip.Portal>
        <BaseTooltip.Positioner side="bottom" sideOffset={6}>
          {/* Assistive technologies read the label on the control itself. */}
          <BaseTooltip.Popup aria-hidden="true" className={styles.popup}>
            {label}
          </BaseTooltip.Popup>
        </BaseTooltip.Positioner>
      </BaseTooltip.Portal>
    </BaseTooltip.Root>
  );
}
