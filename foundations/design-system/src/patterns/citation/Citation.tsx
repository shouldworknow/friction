import { citation } from "../../../styled-system/recipes";
import { Tooltip } from "../../components/tooltip/Tooltip.tsx";

const styles = citation();

export interface CitationProps {
  /** The Run the cited step belongs to. */
  run: number;
  /** The step of the Run, such as the Action that shows what a statement says. */
  step: number;
  /** Where the step is, such as the Evidence pane opened at it. */
  href: string;
  /** Whether the step is the Evidence shown beside the statement. */
  current?: boolean;
}

/**
 * Cites the Evidence for a statement, such as the step of a Run that shows
 * it, briefly as "2·14". Assistive technologies read it in full, as "Run 2,
 * step 14", which a tooltip shows while it's hovered or focused. The full
 * name keeps the brief one's numbers in order, so a person can say what they see.
 */
export function Citation({ run, step, href, current = false }: CitationProps) {
  const name = `Run ${run}, step ${step}`;
  return (
    <Tooltip label={name}>
      <a href={href} aria-current={current ? "true" : undefined} className={styles.root}>
        <span className={styles.spoken}>{name}</span>
        <span aria-hidden="true">
          {run}·{step}
        </span>
      </a>
    </Tooltip>
  );
}
