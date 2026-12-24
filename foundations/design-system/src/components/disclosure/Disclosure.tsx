import { Collapsible } from "@base-ui/react/collapsible";
import { ChevronDown } from "lucide-react";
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
 * Detail a person shows or hides in place, such as a step's evidence, so a
 * view stays brief until they want more. A chevron after its summary turns
 * to point down at the detail once it's shown, and the detail grows into
 * place, moving what follows down with it.
 *
 * ## When to use
 *
 * - Detail that only some people want, such as a run's configuration. An
 *   error's technical detail belongs to `ErrorState`'s `detail`.
 * - Shown from the start with `defaultOpen`, when the detail is usually
 *   wanted.
 *
 * Name the detail in its summary, such as "Evidence".
 *
 * ## Avoid
 *
 * - Switching between views of one thing, such as a finding's summary and
 *   evidence: use `Tabs`.
 *
 * ## Accessibility
 *
 * - Its summary is a button, which Enter and Space press, and which says
 *   whether the detail is shown.
 * - Focus tints and underlines its summary. Forced colors restore the
 *   system's ring.
 * - In browsers that support it, find-in-page still reaches hidden detail,
 *   and shows it.
 */
export function Disclosure({ summary, children, onOpenChange, ...state }: DisclosureProps) {
  return (
    <Collapsible.Root
      {...state}
      onOpenChange={(open) => onOpenChange?.(open)}
      className={styles.root}
    >
      <Collapsible.Trigger className={styles.trigger}>
        <span className={styles.label}>{summary}</span>
        <span className={styles.icon}>
          <Icon icon={ChevronDown} />
        </span>
      </Collapsible.Trigger>
      <Collapsible.Panel hiddenUntilFound className={styles.panel}>
        <div className={styles.detail}>{children}</div>
      </Collapsible.Panel>
    </Collapsible.Root>
  );
}
