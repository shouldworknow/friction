import { createContext, type ReactNode, use, useCallback, useState } from "react";

import { announcer } from "../../../styled-system/recipes";

const styles = announcer();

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
  // Each message is a new node, so a repeated message is announced again.
  key: number;
}

export interface AnnouncerProps {
  children: ReactNode;
}

/**
 * Tells assistive technologies about what happens without a visible change
 * they'd notice, such as a copy that succeeded. The app's shell provides it;
 * components announce through `useAnnounce`.
 */
export function Announcer({ children }: AnnouncerProps) {
  const [polite, setPolite] = useState<Message>({ text: "", key: 0 });
  const [urgent, setUrgent] = useState<Message>({ text: "", key: 0 });
  const announce = useCallback<Announce>((text, options) => {
    const set = options?.urgent ? setUrgent : setPolite;
    set((previous) => ({ text, key: previous.key + 1 }));
  }, []);
  // The regions are there from the start, so what's added to them is announced.
  return (
    <AnnounceContext value={announce}>
      {children}
      <div role="status" className={styles.region}>
        <span key={polite.key}>{polite.text}</span>
      </div>
      <div role="alert" className={styles.region}>
        <span key={urgent.key}>{urgent.text}</span>
      </div>
    </AnnounceContext>
  );
}

/** Announces a message to assistive technologies, from within an `Announcer`. */
export function useAnnounce(): Announce {
  const announce = use(AnnounceContext);
  if (announce === null)
    throw new Error("useAnnounce needs an Announcer around it, such as the Shell.");
  return announce;
}
