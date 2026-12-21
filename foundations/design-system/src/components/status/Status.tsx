import { CircleDashed, CircleDot, LoaderCircle, TriangleAlert } from "lucide-react";

import { status as statusRecipe } from "../../../styled-system/recipes";
import { Icon } from "../icon/Icon.tsx";

/** Where something is in its course, such as a Run. */
export type StatusKind = "waiting" | "active" | "done" | "attention";

export interface StatusProps {
  kind: StatusKind;
  /** Where it is, in a word, such as "Running". */
  children: string;
  /** How far it got, such as "· Step 14" or "after Step 9". */
  detail?: string;
  /**
   * How far something active has got, such as its Steps. Its icon turns once
   * each time this changes, so one that stalls stops moving.
   */
  progress?: number;
}

const icons = {
  waiting: CircleDashed,
  active: LoaderCircle,
  // A full circle rather than a check: being done isn't succeeding.
  done: CircleDot,
  // The shape of a warning, as in a notice.
  attention: TriangleAlert,
} as const;

/**
 * Where something is in its course: waiting to start, under way, done, or
 * in need of attention, such as a Run interrupted before it finished. Told
 * apart by words and shape; one that needs attention is also amber. Being
 * done stays neutral, since it says nothing about how it went.
 */
export function Status({ kind, children, detail, progress }: StatusProps) {
  const styles = statusRecipe({ kind });
  return (
    <span className={styles.root}>
      {/* A new element as it progresses, so its turn starts again. */}
      <span key={kind === "active" ? progress : undefined} className={styles.icon}>
        <Icon icon={icons[kind]} />
      </span>
      {children}
      {detail && <span className={styles.detail}> {detail}</span>}
    </span>
  );
}
