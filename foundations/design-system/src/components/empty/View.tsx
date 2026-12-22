import { CircleX, type LucideIcon } from "lucide-react";
import { createContext, type ReactNode, use } from "react";

import { empty } from "../../../styled-system/recipes";
import { ActionSize } from "../button/Button.tsx";
import { CopyButton } from "../copy/CopyButton.tsx";
import { Disclosure } from "../disclosure/Disclosure.tsx";
import { Icon } from "../icon/Icon.tsx";
import { Text } from "../text/Text.tsx";
import { Drawing, type Situation } from "./Drawing.tsx";

/**
 * How an empty state is laid out: a page for a whole view, with a drawing, or
 * inline for part of one, such as a table, a pane or a tab's panel, in a row.
 */
export type EmptyLayout = "page" | "inline";

/**
 * The layout an empty state takes when none is given: inline within a part of
 * a view that says so, such as a table's message, otherwise a page.
 */
export const DefaultLayout = createContext<EmptyLayout>("page");

export interface ViewProps {
  situation: Situation;
  layout: EmptyLayout | undefined;
  icon?: LucideIcon | undefined;
  title: string;
  description?: string | undefined;
  action?: ReactNode;
  detail?: string | undefined;
}

/**
 * What every empty state shows: a drawing of its situation on a page, or,
 * inline, its words in a row, marked with an icon where it's a failure.
 */
export function View({ situation, layout, icon, title, description, action, detail }: ViewProps) {
  const resolved = layout ?? use(DefaultLayout);
  const failure = situation === "failure";
  const styles = empty({ layout: resolved, tone: failure ? "error" : "quiet" });
  const page = resolved === "page";
  return (
    <div className={styles.root}>
      {page && <Drawing situation={situation} icon={icon} className={styles.drawing} />}
      {!page && failure && (
        <span className={styles.icon}>
          <Icon icon={CircleX} />
        </span>
      )}
      <div className={styles.words}>
        <p className={styles.title}>{title}</p>
        {description && <p className={styles.description}>{description}</p>}
      </div>
      {/* Small, so the words lead and the action follows them. */}
      {action && (
        <div className={styles.action}>
          <ActionSize value="small">{action}</ActionSize>
        </div>
      )}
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
