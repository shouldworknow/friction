import { citation } from "../../../styled-system/recipes";
import { Tooltip } from "../../components/tooltip/Tooltip.tsx";

export interface CitationProps {
  /** The Evidence briefly, as shown, such as "2·14" for step 14 of Run 2. */
  label: string;
  /** The Evidence in full, such as "Run 2, step 14", shown while it's hovered or focused. */
  name: string;
  /** Where the Evidence is, such as the Evidence pane opened at it. */
  href: string;
  /** Whether it's the Evidence shown beside the statement. */
  current?: boolean;
}

/**
 * Cites the Evidence for a statement, such as the step of a Run that shows
 * it, briefly, with its full name in a tooltip. Assistive technologies hear
 * both, the brief form first, so a person can say what they see.
 */
export function Citation({ label, name, href, current = false }: CitationProps) {
  return (
    <Tooltip label={name}>
      <a
        href={href}
        aria-label={`${label}, ${name}`}
        aria-current={current ? "true" : undefined}
        className={citation()}
      >
        {label}
      </a>
    </Tooltip>
  );
}
