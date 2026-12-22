import { CircleX, type LucideIcon } from "lucide-react";
import { createContext, type ReactNode, use } from "react";

import { empty } from "../../../styled-system/recipes";
import { CopyButton } from "../copy/CopyButton.tsx";
import { Disclosure } from "../disclosure/Disclosure.tsx";
import { Icon } from "../icon/Icon.tsx";
import { Text } from "../text/Text.tsx";
import { Drawing, type Situation } from "./Drawing.tsx";

/** How much of a view an empty state stands in for. */
export type EmptySize = "page" | "panel";

/**
 * The size an empty state takes when none is given: a panel within a part of
 * a view, such as a table's message, otherwise a whole page.
 */
export const DefaultSize = createContext<EmptySize>("page");

export interface ViewProps {
  situation: Situation;
  size: EmptySize | undefined;
  icon?: LucideIcon | undefined;
  title: string;
  description?: string | undefined;
  action?: ReactNode;
  detail?: string | undefined;
}

/**
 * What every empty state shows: a drawing of its situation on a whole page,
 * or, within a panel, its words alone, marked as a failure where it is one.
 */
export function View({ situation, size, icon, title, description, action, detail }: ViewProps) {
  const resolved = size ?? use(DefaultSize);
  const failure = situation === "failure";
  const styles = empty({ size: resolved, tone: failure ? "error" : "quiet" });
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
