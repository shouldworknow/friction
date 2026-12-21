import { Collapsible } from "@base-ui/react/collapsible";
import { type ReactNode, useId } from "react";

import { record } from "../../../styled-system/recipes";
import { CopyButton } from "../../components/copy/CopyButton.tsx";
import { JsonTree } from "../../components/json/JsonTree.tsx";

export interface RecordProps {
  /** What the Record captures, such as "Request" or "Message". */
  label: string;
  /**
   * Where it came from, such as "Run 2, Step 14". A link can lead to the
   * surrounding interactions. Leave it out where the surroundings say, as
   * within a step of a Run.
   */
  origin?: ReactNode;
  /**
   * `json` for a JSON value, such as a tool's arguments or response, whose
   * objects and arrays open and close. Text that isn't JSON shows as it is.
   */
  format?: "text" | "json";
  /** The captured content, exactly as it was. */
  children: string;
}

const styles = record();

// Longer text shows this many lines until a person shows the rest.
export const linesShown = 12;

/**
 * Part of an Experience, exactly as captured, such as a request or the
 * response it received. Its caption says what it is and where it came from,
 * and copies it as captured. Text keeps its line breaks and spacing, and
 * long text shows its first lines until a person shows the rest, which the
 * browser's find-in-page reaches too. JSON shows as a tree.
 */
export function Record({ label, origin, format = "text", children }: RecordProps) {
  const id = useId();
  return (
    // Named after its caption, which not every assistive technology does unprompted.
    <figure aria-labelledby={id} className={styles.root}>
      <figcaption className={styles.caption}>
        <span id={id}>
          <span className={styles.label}>{label}</span>
          {origin && (
            <>
              {" · "}
              <span>{origin}</span>
            </>
          )}
        </span>
        <CopyButton text={children} label={`Copy ${label}`} />
      </figcaption>
      <div className={styles.content}>
        {format === "json" ? <JsonTree json={children} label={label} /> : <Text text={children} />}
      </div>
    </figure>
  );
}

function Text({ text }: { text: string }) {
  const lines = text.split("\n");
  // A few more lines show anyway, rather than a button to show them.
  if (lines.length <= linesShown + 3) {
    return (
      <pre className={styles.text}>
        <code>{text}</code>
      </pre>
    );
  }
  return (
    <Collapsible.Root className={styles.long}>
      <pre className={styles.text}>
        <code>
          {lines.slice(0, linesShown).join("\n")}
          <Collapsible.Panel hiddenUntilFound render={<span />} className={styles.rest}>
            {lines.slice(linesShown).join("\n")}
          </Collapsible.Panel>
        </code>
      </pre>
      <Collapsible.Trigger className={styles.more}>
        <span className={styles.closed}>Show all {lines.length} lines</span>
        <span className={styles.opened}>Show fewer lines</span>
      </Collapsible.Trigger>
    </Collapsible.Root>
  );
}
