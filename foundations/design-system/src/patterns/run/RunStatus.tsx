import { CircleDashed, CircleDot, LoaderCircle, TriangleAlert } from "lucide-react";

import { runStatus } from "../../../styled-system/recipes";
import { Icon } from "../../components/icon/Icon.tsx";

/** Where a Run is. Whether its Actor reached the Goal is a separate matter. */
export type RunStatusKind = "waiting" | "running" | "finished" | "interrupted";

export interface RunStatusProps {
  status: RunStatusKind;
  /**
   * How many Steps the Run has taken, where it has started. A running Run's
   * icon turns once with each one.
   */
  steps?: number;
}

const kinds = {
  waiting: { label: "Waiting", icon: CircleDashed },
  running: { label: "Running", icon: LoaderCircle },
  // A full circle rather than a check: finishing isn't succeeding.
  finished: { label: "Finished", icon: CircleDot },
  // The shape of a warning, as in a notice.
  interrupted: { label: "Interrupted", icon: TriangleAlert },
} as const;

function detail(status: RunStatusKind, steps: number | undefined) {
  if (steps === undefined || status === "waiting") return undefined;
  // Steps count from 1, so before the first there's none to name.
  if (status === "interrupted") return steps === 0 ? " before Step 1" : ` after Step ${steps}`;
  if (status === "running") return steps === 0 ? undefined : ` · Step ${steps}`;
  return ` · ${steps} ${steps === 1 ? "Step" : "Steps"}`;
}

/**
 * Where a Run is: waiting to start, running, finished, or interrupted before
 * it finished, with its Evidence kept. Told apart by words and shape; an
 * interrupted Run is also amber, as it needs attention. A Run's Steps, where
 * given, say how far it got, and a running Run's icon turns as it takes them,
 * so one that stalls stops moving.
 */
export function RunStatus({ status, steps }: RunStatusProps) {
  const { label, icon } = kinds[status];
  const styles = runStatus({ status });
  const more = detail(status, steps);
  return (
    <span className={styles.root}>
      {/* A new element with each Step, so its turn starts again. */}
      <span key={status === "running" ? steps : undefined} className={styles.icon}>
        <Icon icon={icon} />
      </span>
      {label}
      {more && <span className={styles.detail}>{more}</span>}
    </span>
  );
}
