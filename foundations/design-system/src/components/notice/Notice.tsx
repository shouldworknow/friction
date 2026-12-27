import type { ReactNode } from "react";

import { notice } from "../../../styled-system/recipes";
import { Icon } from "../icon/Icon.tsx";
import { type NoticeTone, tones } from "./tones.ts";

export type { NoticeTone };

export interface NoticeProps {
  /**
   * Neutral to inform, success for something that went as intended, warning
   * for something that needs attention, such as an interrupted run, and error
   * for something a person can fix.
   */
  tone?: NoticeTone;
  /** What happened, in a sentence. */
  title: string;
  /** What it means, or what a person can do about it. */
  children?: ReactNode;
  /** What a person can do about it, such as a button to try again. */
  action?: ReactNode;
}

/**
 * Tells a person something about the page or what they did, such as a run
 * that was interrupted, and what they can do about it. It stays while it
 * applies.
 *
 * ## When to use
 *
 * - **Neutral**, the default, to inform, such as how runs keep their evidence.
 * - **Success** for something that went as intended, where it matters later.
 * - **Warning** for something that needs attention, such as an interrupted run.
 * - **Error** for something a person can fix, saying how.
 *
 * Say what happened in its title, in a sentence. Below it, say what it means
 * or what a person can do, and offer that as its action where there is one.
 *
 * ## Avoid
 *
 * - Confirming what a person just did, such as starting an investigation:
 *   show a toast with `useToast`, which goes by itself.
 * - Standing in for a page that has nothing to show, or that failed to load:
 *   use `Empty` or `ErrorState`.
 *
 * ## Accessibility
 *
 * - Its icon names its tone, such as "Warning", and its color repeats it.
 * - An error is an alert, which assistive technologies announce when it
 *   appears. Other notices stay quiet: where one appears after something a
 *   person did, the page announces it with `useAnnounce`.
 * - Forced colors keep its edge.
 */
export function Notice({ tone = "neutral", title, children, action }: NoticeProps) {
  const styles = notice({ tone });
  const { label, icon } = tones[tone];
  return (
    <div role={tone === "error" ? "alert" : undefined} className={styles.root}>
      <span className={styles.icon}>
        <Icon icon={icon} label={label} />
      </span>
      <div className={styles.body}>
        <div className={styles.content}>
          <p className={styles.title}>{title}</p>
          {children != null && <div className={styles.description}>{children}</div>}
        </div>
        {action && <div className={styles.action}>{action}</div>}
      </div>
    </div>
  );
}
