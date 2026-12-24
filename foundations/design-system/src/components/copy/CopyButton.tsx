import { Check, CircleAlert, Copy } from "lucide-react";
import { useEffect, useState } from "react";

import { useAnnounce } from "../announcer/Announcer.tsx";
import { Button } from "../button/Button.tsx";

// How long a copy's result shows, before the button reads as ready again.
export const resultFor = 2000;

export interface CopyButtonProps {
  /** What to copy, such as a record's content. */
  text: string;
  /** Names what it copies, such as "Copy record". */
  label?: string;
  size?: "default" | "small";
  disabled?: boolean;
}

interface Result {
  outcome: "ready" | "copied" | "failed";
  // Each copy is a new result, so a second one shows for its full time.
  attempt: number;
}

const icons = { ready: Copy, copied: Check, failed: CircleAlert } as const;

const failure = "Couldn’t copy";

/**
 * Copies text, such as a record, to the clipboard, from a button with only
 * an icon. It announces through the `Announcer` around it, such as the
 * Shell's.
 *
 * ## When to use
 *
 * - Copying text a person will use elsewhere, such as a record's content.
 *
 * Name what it copies in its label, such as "Copy record".
 *
 * ## Avoid
 *
 * - Copying as one of several actions on something: offer it as an item in
 *   their `Menu`, such as "Copy record".
 *
 * ## Accessibility
 *
 * - Its label names it, and shows in a tooltip while it's hovered or
 *   focused.
 * - A check confirms a copy for a moment, and assistive technologies hear
 *   "Copied", each time.
 * - If copying fails, such as without a clipboard on a page served
 *   insecurely, an alert icon and its name say so for a moment, and
 *   assistive technologies hear it at once.
 * - Its announcements are heard inside a dialog too.
 */
export function CopyButton({
  text,
  label = "Copy",
  size = "small",
  disabled = false,
}: CopyButtonProps) {
  const announce = useAnnounce();
  const [result, setResult] = useState<Result>({ outcome: "ready", attempt: 0 });
  useEffect(() => {
    if (result.outcome === "ready") return undefined;
    const timer = setTimeout(
      () => setResult(({ attempt }) => ({ outcome: "ready", attempt })),
      resultFor,
    );
    return () => clearTimeout(timer);
  }, [result]);
  const settle = (outcome: Result["outcome"]) =>
    setResult(({ attempt }) => ({ outcome, attempt: attempt + 1 }));
  const copy = () => {
    // Inside a promise, so a missing clipboard, as on an insecure page, fails like a refusal.
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(text))
      .then(
        () => {
          settle("copied");
          announce("Copied");
        },
        () => {
          settle("failed");
          announce(failure, { urgent: true });
        },
      );
  };
  return (
    <Button
      icon={icons[result.outcome]}
      label={result.outcome === "failed" ? failure : label}
      size={size}
      disabled={disabled}
      onClick={copy}
    />
  );
}
