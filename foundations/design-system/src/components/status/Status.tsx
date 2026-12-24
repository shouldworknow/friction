import { CircleDashed, CircleDot, LoaderCircle, TriangleAlert } from "lucide-react";

import { status as statusRecipe } from "../../../styled-system/recipes";
import { Icon } from "../icon/Icon.tsx";

/** Where something is in its course, such as a run. */
export type StatusKind = "waiting" | "active" | "done" | "attention";

export interface StatusProps {
  kind: StatusKind;
  /** Where it is, in a word, such as "Running". */
  children: string;
  /** How far it got, reading on from its word, such as "at step 14" or "after step 9". */
  detail?: string;
  /**
   * How far something active has got, such as its steps. Its icon turns once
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
 * Where something is in its course, such as a run: waiting to start, under
 * way, done, or in need of attention.
 *
 * ## When to use
 *
 * - **Waiting** for something yet to start, such as a run waiting its turn.
 * - **Active** for something under way, with how far it got as its detail,
 *   such as "at step 14". Pass its `progress` too, so its icon turns as it
 *   moves on and one that stalls stops moving.
 * - **Done** for something finished. It stays neutral, since being done says
 *   nothing about how it went, such as whether a run's actor reached its goal.
 * - **Attention** for something that needs it, such as a run interrupted
 *   before it finished, in amber.
 *
 * Say where it is in a word, such as "Running", and how far it got in a
 * detail that reads on from it, such as "Finished in 18 steps".
 *
 * ## Avoid
 *
 * - Classifying something, such as an actor's kind: use `Badge`.
 * - Explaining what happened or what a person can do about it, such as for
 *   an interrupted run: add a `Notice`.
 *
 * ## Accessibility
 *
 * - Its words say where it is. Its icon repeats it by shape and is hidden
 *   from assistive technologies; amber repeats that it needs attention.
 * - An active icon turns once each time its progress changes, and stays
 *   still for anyone who prefers less motion.
 * - It isn't announced when it changes. Where a change matters to a person,
 *   announce it with `useAnnounce`.
 * - Forced colors set it in the system's text color, so its words and shape
 *   tell it apart.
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
