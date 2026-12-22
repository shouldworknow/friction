import { citation } from "../../../styled-system/recipes";
import { Tooltip } from "../../components/tooltip/Tooltip.tsx";

export interface CitationProps {
  /** The Evidence briefly, as shown, such as "R2 S14" for Step 14 of Run 2. */
  label: string;
  /** The Evidence in full, such as "Run 2, Step 14", shown while it's hovered or focused. */
  name: string;
  /** Where the Evidence is, such as the Evidence pane opened at it. */
  href: string;
  /** Whether it's the Evidence shown beside the statement. */
  current?: boolean;
}

/**
 * Cites the Evidence for a statement, such as the Step of a Run that shows
 * it, briefly, with its full name in a tooltip.
 *
 * ## When to use
 *
 * - Citing the Evidence for a statement, such as an Observation or a
 *   Finding, right after what it supports.
 * - **Current** for the Evidence shown beside the statement.
 *
 * Give its label briefly, such as "R2 S14" for Step 14 of Run 2, and its name
 * in full, such as "Run 2, Step 14". Copying the statement copies only
 * what's shown.
 *
 * ## Avoid
 *
 * - Leading anywhere but to Evidence: use a `Link`.
 *
 * ## Accessibility
 *
 * - A link named by both forms, the brief one first, such as "R2 S14, Run 2,
 *   Step 14", so a person can say what they see.
 * - Its tooltip shows its full name while it's hovered or focused, and is
 *   hidden from assistive technologies, which hear the name on the link.
 * - Focus tints and underlines it. The current one is filled, outlined in
 *   forced colors, and marked as current for assistive technologies.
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
