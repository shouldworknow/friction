import { LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";

import { loading, skeleton } from "../../../styled-system/recipes";
import { Icon } from "../icon/Icon.tsx";

const styles = loading();
const placeholder = skeleton();

// Most views load faster than this, so nothing flashes before they appear.
export const loadingDelay = 400;

export interface LoadingProps {
  /** What's loading, such as "Loading findings". */
  label: string;
}

/** Whether loading has taken long enough to notice, so something shows. */
export function useNoticeable(): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setShown(true), loadingDelay);
    return () => clearTimeout(timer);
  }, []);
  return shown;
}

/**
 * Stands in for a view while it loads, saying what's loading. `Skeleton`
 * stands in for a list, in its shape.
 *
 * ## When to use
 *
 * - **Loading** for a view, saying what's loading, such as "Loading
 *   findings".
 * - **Skeleton** for a list, with about as many rows as it will have, so
 *   nothing jumps when it arrives.
 *
 * Both appear only once loading takes long enough to notice, so nothing
 * flashes before most views appear.
 *
 * ## Avoid
 *
 * - A table's rows: use `Table.Loading`, in its body.
 * - A task that says how much is done, such as runs finishing: use
 *   `Progress`.
 * - An action a person just started: make its `Button` pending.
 *
 * ## Accessibility
 *
 * - A status, there from the start, so assistive technologies announce what's
 *   loading when it appears. They hear a skeleton's label, not its shapes.
 * - Loading turns steadily and a skeleton pulses gently. Both stay still with
 *   reduced motion.
 */
export function Loading({ label }: LoadingProps) {
  const shown = useNoticeable();
  // The status is there from the start, so its message is announced when it appears.
  return (
    <div role="status" className={styles.root}>
      {shown && (
        <>
          <span className={styles.icon}>
            <Icon icon={LoaderCircle} />
          </span>
          {label}
        </>
      )}
    </div>
  );
}

export interface SkeletonProps {
  /** What's loading, such as "Loading findings", for assistive technologies. */
  label: string;
  /** About as many rows as the list will have, so little moves when it arrives. */
  rows?: number;
}

/**
 * Stands in for a list while it loads, in its shape, so nothing jumps when
 * it arrives. Like `Loading`, it appears only once loading takes long enough
 * to notice, and assistive technologies hear what's loading. It pulses
 * gently, and stays still with reduced motion.
 */
export function Skeleton({ label, rows = 5 }: SkeletonProps) {
  const shown = useNoticeable();
  return (
    <div role="status" className={placeholder.root}>
      {shown && (
        <>
          <span className={placeholder.label}>{label}</span>
          {Array.from({ length: rows }, (_, row) => (
            <div key={row} data-row="" aria-hidden className={placeholder.row}>
              <span className={placeholder.title} />
              <span className={placeholder.detail} />
            </div>
          ))}
        </>
      )}
    </div>
  );
}
