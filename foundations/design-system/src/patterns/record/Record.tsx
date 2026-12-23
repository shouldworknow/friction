import { Collapsible } from "@base-ui/react/collapsible";
import { useMemo } from "react";

import { record } from "../../../styled-system/recipes";
import { Citation } from "../citation/Citation.tsx";
import { CopyButton } from "../../components/copy/CopyButton.tsx";
import { formatCount } from "../../components/figures/format.ts";
import { JsonTree } from "../../components/json/JsonTree.tsx";
import { parseJson } from "../../components/json/parse.ts";
import { inSentence } from "../../components/text/sentence.ts";

export interface RecordProps {
  /** What the record captures, such as "Request" or "Message". */
  label: string;
  /**
   * Where it came from, as a citation gives it: briefly, as shown, such as
   * "R2 S14", in full, such as "Run 2, step 14", and where the surrounding
   * interactions are. Leave it out where the surroundings say, as within a
   * step of a run.
   */
  origin?: { label: string; name: string; href?: string };
  /**
   * `json` for a JSON value, such as a tool's arguments or response, whose
   * objects and arrays open and close. Text that isn't JSON shows as it is.
   */
  format?: "text" | "json";
  /** The captured content, exactly as it was. */
  children: string;
}

const styles = record();

// Longer text shows this many lines, or this many characters of a long
// line, until a person shows the rest.
export const linesShown = 12;
export const charactersShown = 2000;

/**
 * Part of an experience, exactly as captured, such as a request or the
 * response it received. Its caption says what it is and where it came from,
 * and copies it as captured.
 *
 * ## When to use
 *
 * - Showing what was captured, verbatim, such as a request, a response, a
 *   message or a log.
 * - **Text**, the default, keeps its line breaks and spacing. Long lines
 *   wrap, and long text shows its first lines, or the start of a very long
 *   line, until a person shows the rest.
 * - **JSON** for a JSON value, such as a tool's arguments or response, as a
 *   tree whose objects and arrays open and close. JSON that doesn't parse,
 *   such as a response cut short, shows as text.
 *
 * Give it an origin, such as R2 S14 for step 14 of run 2, which cites it
 * like a `Citation`, as (R2 S14), and can lead to the surrounding
 * interactions. Leave it
 * out where the surroundings say, as within a step of a run.
 *
 * ## Avoid
 *
 * - Tidying what was captured, such as reformatting its JSON: give it the
 *   content exactly as it was.
 * - Friction's own writing about it, such as why a finding matters: use an
 *   `Interpretation`.
 *
 * ## Accessibility
 *
 * - A figure named by its caption, such as "Request, Run 2, step 14", since
 *   not every assistive technology names it unprompted.
 * - Its copy button is named after it, such as "Copy request".
 * - The button that shows the rest of long text says how much there is,
 *   such as "Show all 40 lines", and whether it's open. In browsers that
 *   support it, find-in-page reaches the rest too, and shows it.
 */
export function Record({ label, origin, format = "text", children }: RecordProps) {
  return (
    // Named after its caption, which not every assistive technology does
    // unprompted, with its origin in full rather than as shown.
    <figure aria-label={origin ? `${label}, ${origin.name}` : label} className={styles.root}>
      <figcaption className={styles.caption}>
        <span>
          <span className={styles.label}>{label}</span>
          {origin && (
            <>
              {/* A space, so the caption copies as it reads. */}{" "}
              <span className={styles.origin}>
                {origin.href === undefined ? (
                  `(${origin.label})`
                ) : (
                  <Citation
                    evidence={[{ label: origin.label, name: origin.name, href: origin.href }]}
                  />
                )}
              </span>
            </>
          )}
        </span>
        <CopyButton text={children} label={`Copy ${inSentence(label)}`} />
      </figcaption>
      <div className={styles.content}>
        {format === "json" ? <Json json={children} label={label} /> : <Text text={children} />}
      </div>
    </figure>
  );
}

// Shows as text when it isn't JSON, such as a truncated response.
function Json({ json, label }: { json: string; label: string }) {
  const node = useMemo(() => parseJson(json), [json]);
  return node === null ? <Text text={json} /> : <JsonTree node={node} label={label} />;
}

function Text({ text }: { text: string }) {
  const end = shownUntil(text);
  if (end === null) {
    return (
      <pre className={styles.text}>
        <code>{text}</code>
      </pre>
    );
  }
  const lines = text.split("\n").length;
  return (
    <Collapsible.Root className={styles.long}>
      <pre className={styles.text}>
        <code>
          {text.slice(0, end)}
          <Collapsible.Panel hiddenUntilFound render={<span />} className={styles.rest}>
            {text.slice(end)}
          </Collapsible.Panel>
        </code>
      </pre>
      <Collapsible.Trigger className={styles.more}>
        <span className={styles.closed}>
          {lines > 1
            ? `Show all ${formatCount(lines, "line", "lines")}`
            : `Show all ${formatCount(text.length, "character", "characters")}`}
        </span>
        <span className={styles.opened}>Show less</span>
      </Collapsible.Trigger>
    </Collapsible.Root>
  );
}

// Where shown text ends: after its first lines, or partway through a long
// line. Nothing when a little more would show it all.
function shownUntil(text: string): number | null {
  let end = -1;
  for (let line = 0; line < linesShown && end < charactersShown; line += 1) {
    end = text.indexOf("\n", end + 1);
    if (end === -1) break;
  }
  const shown = end === -1 ? charactersShown : Math.min(end, charactersShown);
  const rest = text.slice(shown);
  const short = rest.split("\n").length - 1 <= 3 && rest.length < charactersShown / 4;
  return short ? null : shown;
}
