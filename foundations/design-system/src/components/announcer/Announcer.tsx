import {
  createContext,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  use,
  useCallback,
  useEffect,
  useState,
} from "react";
import { createPortal } from "react-dom";

import { announcer } from "../../../styled-system/recipes";
import { useClientValue } from "../client.ts";

const styles = announcer();

export const announcedFor = 5000;

export interface AnnounceOptions {
  /**
   * Interrupts whatever assistive technologies are saying, for what a person
   * must hear now, such as an action that failed. Otherwise it waits its turn.
   */
  urgent?: boolean;
}

export type Announce = (message: string, options?: AnnounceOptions) => void;

const AnnounceContext = createContext<Announce | null>(null);

interface Message {
  text: string;
  // A new key makes a new node, so a repeated message is announced again.
  key: number;
}

function useMessage(): [Message, Dispatch<SetStateAction<Message>>] {
  const [message, setMessage] = useState<Message>({ text: "", key: 0 });
  useEffect(() => {
    if (message.text === "") return undefined;
    const timer = setTimeout(() => setMessage(({ key }) => ({ text: "", key })), announcedFor);
    return () => clearTimeout(timer);
  }, [message]);
  return [message, setMessage];
}

export interface AnnouncerProps {
  children: ReactNode;
}

/**
 * Tells assistive technologies about what happens without a visible change
 * they'd notice, such as a copy that succeeded. `Shell.Root` provides it;
 * components announce through `useAnnounce`.
 *
 * ## When to use
 *
 * - Announcing what happened where nothing visible changes that a person
 *   would notice, such as findings refreshed or a copy that succeeded, with
 *   `useAnnounce`.
 * - Urgent, with `announce(message, { urgent: true })`, for what a person
 *   must hear now, such as an action that failed. Otherwise a message waits
 *   its turn.
 * - Around a page only where there's no shell, which has one already.
 *
 * ## Avoid
 *
 * - Telling everyone, not only people using assistive technologies, about
 *   something that just happened: show a toast with `useToast`, which
 *   they hear too.
 * - Announcing what a component already announces, such as a `Notice` that's
 *   an error or a `Loading` status.
 *
 * ## Accessibility
 *
 * - Its messages are in the page, unseen, from the start, so what's added is
 *   announced, and a repeated message is announced again.
 * - A message stays long enough to be read, then clears, so nobody browsing
 *   the page later comes across it.
 * - They're still heard while a modal dialog hides the rest of the page.
 */
export function Announcer({ children }: AnnouncerProps) {
  const [polite, setPolite] = useMessage();
  const [urgent, setUrgent] = useMessage();
  // A server has no page to put the regions in.
  const body = useClientValue(() => document.body, null);
  const announce = useCallback<Announce>(
    (text, options) => {
      const set = options?.urgent ? setUrgent : setPolite;
      set((previous) => ({ text, key: previous.key + 1 }));
    },
    [setPolite, setUrgent],
  );

  // Only what's added to a region already in the page is announced. Though the roles imply
  // `aria-live`, stating it keeps the regions heard while a modal dialog hides the page.
  return (
    <AnnounceContext value={announce}>
      {children}
      {body &&
        createPortal(
          <div data-announcer="">
            <div role="status" aria-live="polite" aria-atomic="true" className={styles.region}>
              <span key={polite.key}>{polite.text}</span>
            </div>
            <div role="alert" aria-live="assertive" aria-atomic="true" className={styles.region}>
              <span key={urgent.key}>{urgent.text}</span>
            </div>
          </div>,
          body,
        )}
    </AnnounceContext>
  );
}

/** Announces a message to assistive technologies, from within an `Announcer`. */
export function useAnnounce(): Announce {
  const announce = use(AnnounceContext);
  if (announce === null) {
    throw new Error("useAnnounce needs an Announcer around it, such as the Shell.");
  }
  return announce;
}
