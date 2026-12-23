import { CircleX } from "lucide-react";
import { type ReactNode, use } from "react";

import { empty } from "../../../styled-system/recipes";
import { CopyButton } from "../copy/CopyButton.tsx";
import { Disclosure } from "../disclosure/Disclosure.tsx";
import { Icon } from "../icon/Icon.tsx";
import { Text } from "../text/Text.tsx";
import { Drawing, type Scene, type Situation } from "./Drawing.tsx";
import { DefaultLayout, type EmptyLayout } from "./layout.ts";

export interface ViewProps {
  situation: Situation;
  layout: EmptyLayout | undefined;
  scene?: Scene | undefined;
  title: string;
  description?: string | undefined;
  action?: ReactNode;
  detail?: string | undefined;
}

/**
 * What every empty state shows: its words, beneath its scene on a page, or in
 * a row inline, and marked with the error's icon where it's a failure.
 */
export function View({ situation, layout, scene, title, description, action, detail }: ViewProps) {
  const resolved = layout ?? use(DefaultLayout);
  const failure = situation === "failure";
  const styles = empty({ layout: resolved, tone: failure ? "error" : "quiet" });
  const page = resolved === "page";
  return (
    <div className={styles.root}>
      {page && scene && <Drawing scene={scene} className={styles.drawing} />}
      {failure && (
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
