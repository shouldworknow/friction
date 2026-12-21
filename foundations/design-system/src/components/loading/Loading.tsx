import { LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";

import { loading, skeleton } from "../../../styled-system/recipes";
import { Icon } from "../icon/Icon.tsx";

const styles = loading();
const placeholder = skeleton();

// Most views load faster than this, so nothing flashes before they appear.
export const loadingDelay = 400;

export interface LoadingProps {
  /** What's loading, such as "Loading Findings". */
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
 * Stands in for a view while it loads. It appears only once loading takes
 * long enough to notice, then says what's loading, which assistive
 * technologies announce. It turns steadily, and stays still with reduced motion.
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
  /** What's loading, such as "Loading Findings", for assistive technologies. */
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
