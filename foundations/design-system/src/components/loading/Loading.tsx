import { LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";

import { loading } from "../../../styled-system/recipes";
import { Icon } from "../icon/Icon.tsx";

const styles = loading();

// Most views load faster than this, so nothing flashes before they appear.
export const loadingDelay = 400;

export interface LoadingProps {
  /** What's loading, such as "Loading Findings". */
  label: string;
}

/**
 * Stands in for a view while it loads. It appears only once loading takes
 * long enough to notice, then says what's loading, which assistive
 * technologies announce. It turns steadily, and stays still with reduced motion.
 */
export function Loading({ label }: LoadingProps) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setShown(true), loadingDelay);
    return () => clearTimeout(timer);
  }, []);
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
