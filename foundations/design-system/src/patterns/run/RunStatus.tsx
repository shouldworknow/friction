import { CircleAlert, CircleCheck, CircleDashed, LoaderCircle } from "lucide-react";

import { runStatus } from "../../../styled-system/recipes";
import { Icon } from "../../components/icon/Icon.tsx";

/** Where a Run is. Whether its Actor reached the Goal is a separate matter. */
export type RunStatusKind = "waiting" | "running" | "finished" | "interrupted";

export interface RunStatusProps {
  status: RunStatusKind;
  /** How many Steps the Run has taken, where it has started. */
  steps?: number;
}

const kinds = {
  waiting: { label: "Waiting", icon: CircleDashed },
  running: { label: "Running", icon: LoaderCircle },
  finished: { label: "Finished", icon: CircleCheck },
  interrupted: { label: "Interrupted", icon: CircleAlert },
} as const;

function detail(status: RunStatusKind, steps: number | undefined) {
  if (steps === undefined || status === "waiting") return undefined;
  if (status === "running") return ` · Step ${steps}`;
  if (status === "interrupted") return ` after Step ${steps}`;
  return ` · ${steps} ${steps === 1 ? "Step" : "Steps"}`;
}

/**
 * Where a Run is: waiting to start, running, finished, or interrupted before
 * it finished, with its Evidence kept. Told apart by words and shape; an
 * interrupted Run is also amber, as it needs attention. A Run's Steps, where
 * given, say how far it got.
 */
export function RunStatus({ status, steps }: RunStatusProps) {
  const { label, icon } = kinds[status];
  const styles = runStatus({ status });
  const more = detail(status, steps);
  return (
    <span className={styles.root}>
      <span className={styles.icon}>
        <Icon icon={icon} />
      </span>
      {label}
      {more && <span className={styles.detail}>{more}</span>}
    </span>
  );
}
