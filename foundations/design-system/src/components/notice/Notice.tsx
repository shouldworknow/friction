import { CircleCheck, CircleX, Info, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

import { notice } from "../../../styled-system/recipes";
import { Icon } from "../icon/Icon.tsx";

export type NoticeTone = "neutral" | "success" | "warning" | "error";

export interface NoticeProps {
  /**
   * Neutral to inform, success for something that went as intended, warning
   * for something that needs attention, such as an interrupted Run, and error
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

const icons = { neutral: Info, success: CircleCheck, warning: TriangleAlert, error: CircleX };

/**
 * Tells a person something about the page or what they did, such as a Run
 * that was interrupted, and what they can do about it. Its shape and words
 * say what kind of notice it is; its color repeats them. An error interrupts
 * assistive technologies when it appears; other notices wait their turn.
 */
export function Notice({ tone = "neutral", title, children, action }: NoticeProps) {
  const styles = notice({ tone });
  return (
    <div role={tone === "error" ? "alert" : "status"} className={styles.root}>
      <span className={styles.icon}>
        <Icon icon={icons[tone]} />
      </span>
      <div className={styles.content}>
        <p className={styles.title}>{title}</p>
        {children && <div className={styles.description}>{children}</div>}
      </div>
      {action && <div className={styles.action}>{action}</div>}
    </div>
  );
}
