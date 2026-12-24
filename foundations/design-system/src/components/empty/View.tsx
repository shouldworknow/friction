import { Collapsible } from "@base-ui/react/collapsible";
import { ChevronDown, CircleX } from "lucide-react";
import { type ReactNode, use } from "react";

import { button, empty } from "../../../styled-system/recipes";
import { CopyButton } from "../copy/CopyButton.tsx";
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

// A plain, small button, beside the action, that opens the details.
const detailsButton = button({ size: "small", emphasis: "plain" });

interface MoreProps {
  styles: ReturnType<typeof empty>;
  action: ReactNode;
  detail: string | undefined;
}

// Its action and the button for its details on one row, and the details
// beneath, laid out as the state's own parts.
function More({ styles, action, detail }: MoreProps) {
  return (
    <Collapsible.Root className={styles.more}>
      <div className={styles.action}>
        {action}
        {detail && (
          <Collapsible.Trigger className={detailsButton}>
            Details
            <span className={styles.chevron}>
              <Icon icon={ChevronDown} />
            </span>
          </Collapsible.Trigger>
        )}
      </div>
      {detail && (
        <Collapsible.Panel hiddenUntilFound className={styles.detail}>
          <div className={styles.spacer}>
            <div className={styles.report}>
              <Text as="code" variant="record">
                {detail}
              </Text>
              <CopyButton text={detail} label="Copy details" />
            </div>
          </div>
        </Collapsible.Panel>
      )}
    </Collapsible.Root>
  );
}

/**
 * What every empty state shows: its words, beneath its scene on a page, or in
 * a row inline, and marked with the error's icon beside its title where it's
 * a failure. Its action and the button that opens its details share a row,
 * and the details open beneath, in a quiet panel.
 */
export function View({ situation, layout, scene, title, description, action, detail }: ViewProps) {
  const resolved = layout ?? use(DefaultLayout);
  const failure = situation === "failure";
  const styles = empty({ layout: resolved, tone: failure ? "error" : "quiet" });
  const page = resolved === "page";
  return (
    <div className={styles.root}>
      {page && scene && <Drawing scene={scene} className={styles.drawing} />}
      <div className={styles.words}>
        <p className={styles.title}>
          {failure && (
            <span className={styles.icon}>
              <Icon icon={CircleX} />
            </span>
          )}
          {title}
        </p>
        {description && <p className={styles.description}>{description}</p>}
      </div>
      {(action !== undefined || detail !== undefined) && (
        <More styles={styles} action={action} detail={detail} />
      )}
    </div>
  );
}
