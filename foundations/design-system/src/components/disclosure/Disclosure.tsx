import { Collapsible } from "@base-ui/react/collapsible";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

import { disclosure } from "../../../styled-system/recipes";
import { Icon } from "../icon/Icon.tsx";

const styles = disclosure();

export interface DisclosureProps {
  /** Names the detail, such as "Evidence" or "Run configuration". */
  summary: string;
  /** The detail, hidden until a person shows it. */
  children: ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/**
 * Detail a person shows or hides in place, such as a Step's Evidence, so a
 * view stays brief until they want more. The browser's find-in-page still
 * reaches hidden detail, and shows it.
 */
export function Disclosure({ summary, children, onOpenChange, ...state }: DisclosureProps) {
  return (
    <Collapsible.Root
      {...state}
      onOpenChange={(open) => onOpenChange?.(open)}
      className={styles.root}
    >
      <Collapsible.Trigger className={styles.trigger}>
        <span className={styles.icon}>
          <Icon icon={ChevronRight} />
        </span>
        <span className={styles.label}>{summary}</span>
      </Collapsible.Trigger>
      <Collapsible.Panel hiddenUntilFound className={styles.panel}>
        {children}
      </Collapsible.Panel>
    </Collapsible.Root>
  );
}
