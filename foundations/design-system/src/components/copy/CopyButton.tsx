import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";

import { useAnnounce } from "../announcer/Announcer.tsx";
import { Button } from "../button/Button.tsx";

// How long the check stays after copying, before the button can copy again at a glance.
export const copiedFor = 2000;

export interface CopyButtonProps {
  /** What to copy, such as a Record's content. */
  text: string;
  /** Names what it copies, such as "Copy Record". */
  label?: string;
  size?: "default" | "small";
}

/**
 * Copies text, such as a Record, to the clipboard. A check confirms it
 * worked, and assistive technologies hear "Copied". If copying fails, they
 * hear why at once.
 */
export function CopyButton({ text, label = "Copy", size = "small" }: CopyButtonProps) {
  const announce = useAnnounce();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), copiedFor);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = () => {
    navigator.clipboard.writeText(text).then(
      () => {
        setCopied(true);
        announce("Copied");
      },
      () => announce("Couldn’t copy. Select the text and copy it instead.", { urgent: true }),
    );
  };
  return <Button icon={copied ? Check : Copy} label={label} size={size} onClick={copy} />;
}
