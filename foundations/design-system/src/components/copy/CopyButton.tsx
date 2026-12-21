import { Check, CircleAlert, Copy } from "lucide-react";
import { useEffect, useState } from "react";

import { useAnnounce } from "../announcer/Announcer.tsx";
import { Button } from "../button/Button.tsx";

// How long a copy's result shows, before the button reads as ready again.
export const resultFor = 2000;

export interface CopyButtonProps {
  /** What to copy, such as a Record's content. */
  text: string;
  /** Names what it copies, such as "Copy Record". */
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
 * Copies text, such as a Record, to the clipboard. A check confirms it
 * worked, and assistive technologies hear "Copied". If it fails, an alert
 * icon and the button's name say so, and assistive technologies hear it at once.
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
