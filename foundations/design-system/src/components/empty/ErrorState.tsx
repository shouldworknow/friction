import { CircleX, SearchX } from "lucide-react";
import type { ReactNode } from "react";

import { empty } from "../../../styled-system/recipes";
import { CopyButton } from "../copy/CopyButton.tsx";
import { Disclosure } from "../disclosure/Disclosure.tsx";
import { Icon } from "../icon/Icon.tsx";
import { Text } from "../text/Text.tsx";

const kinds = {
  failure: { styles: empty({ tone: "error" }), icon: CircleX },
  notFound: { styles: empty(), icon: SearchX },
} as const;

export interface ErrorStateProps {
  /**
   * A failure, such as content that couldn't load, which a person can try
   * again, or something that doesn't exist, such as a page, which isn't an
   * error they can fix and stays quiet.
   */
  kind?: "failure" | "notFound";
  /** What failed, such as "Couldn’t load Findings". */
  title: string;
  /** Why, if known, and what a person can do, in a sentence. */
  description?: string;
  /** What a person can do about it, such as a button to try again. */
  action?: ReactNode;
  /**
   * Technical detail for a report, such as the error and a request's
   * identifier. It stays hidden until asked for, and can be copied.
   */
  detail?: string;
}

/**
 * Stands in for a view that couldn't show its content, such as Findings that
 * failed to load, or a page that doesn't exist. It says what failed, what to
 * do, and keeps technical detail at hand. Like a `Notice`, it stays quiet:
 * announcing it is up to the page.
 */
export function ErrorState({
  kind = "failure",
  title,
  description,
  action,
  detail,
}: ErrorStateProps) {
  const { styles, icon } = kinds[kind];
  return (
    <div className={styles.root}>
      <span className={styles.icon}>
        <Icon icon={icon} />
      </span>
      <p className={styles.title}>{title}</p>
      {description && <p className={styles.description}>{description}</p>}
      {action && <div className={styles.action}>{action}</div>}
      {detail && (
        <div className={styles.detail}>
          <Disclosure summary="Details">
            <div className={styles.report}>
              <Text as="code" variant="record">
                {detail}
              </Text>
              <CopyButton text={detail} label="Copy details" />
            </div>
          </Disclosure>
        </div>
      )}
    </div>
  );
}
