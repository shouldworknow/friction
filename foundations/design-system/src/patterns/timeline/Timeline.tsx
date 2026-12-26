import type { ReactNode } from "react";

import { timeline } from "../../../styled-system/recipes";
import { Icon } from "../../components/icon/Icon.tsx";
import { useFollow } from "../../components/link/Link.tsx";
import { WithinLink } from "../../components/link/within.ts";
import { type ActorKind, actorKinds } from "../actor/kinds.ts";

export interface TimelineRootProps {
  /** Names what happened, such as "What happened" or "Run 2's steps". */
  label: string;
  /** Its `Timeline.Message`s and `Timeline.Entry`s, in the order they happened. */
  children: ReactNode;
}

interface MomentProps {
  /**
   * When it happened, such as an exact `Time` for the first and how long
   * after it, such as "+0:15", for the rest.
   */
  at: ReactNode;
  /** Shows more about it, such as its record in the shell's pane. */
  href?: string | undefined;
  /** Whether what it leads to is shown. */
  current?: boolean;
}

export interface TimelineMessageProps extends MomentProps {
  /** Whether a person or an AI agent said it, which its icon shows. */
  from: ActorKind;
  /** Who said it, such as "Claude Code". */
  name: string;
  /** What they said. Its line breaks show. */
  children: ReactNode;
}

export interface TimelineEntryProps extends MomentProps {
  /** Marks it in amber among the others. What it holds says why, such as with a `Status`. */
  attention?: boolean;
  /** What happened, on a line, such as a tool's name and whether it failed. */
  children: ReactNode;
}

/**
 * What happened, in order, along a line, such as what a person asked a coding
 * agent and each thing it did. Build it from what was said, as `Message`s,
 * and what happened between, as `Entry`s.
 *
 * ## When to use
 *
 * - Following a source or a run from start to end, where the order is what
 *   explains it.
 * - `Timeline.Message` for what a person asked and how an AI agent answered:
 *   the points a person reads first.
 * - `Timeline.Entry` for each thing in between, such as a call or a passing
 *   remark, on a line of its own.
 *
 * Lead from each to its detail with an `href`, such as to its record beside
 * the timeline, and mark the one shown as `current`. While it loads, use a
 * `Skeleton`.
 *
 * ## Avoid
 *
 * - Comparing values across things, such as every run's duration: use a
 *   `Table`.
 * - A relative time, such as "3 hours ago", which hides how far apart things
 *   happened.
 * - An amber dot alone: say what needs attention in the entry too.
 *
 * ## Accessibility
 *
 * - An ordered list, named by its label. The line and its dots go unspoken.
 * - A message says whether a person or an AI agent said it, as its icon
 *   shows.
 * - An item that leads somewhere is one link, which holds all of it. The one
 *   shown is marked as current, and outlined in forced colors.
 * - Focus tints an item and marks its leading edge, or shows a ring in forced
 *   colors.
 */
function Root({ label, children }: TimelineRootProps) {
  return (
    <ol aria-label={label} className={timeline().root}>
      {children}
    </ol>
  );
}

interface ItemProps extends MomentProps {
  styles: ReturnType<typeof timeline>;
  marker: ReactNode;
  children: ReactNode;
}

function Item({ styles, marker, at, href, current, children }: ItemProps) {
  const follow = useFollow();
  const shared = {
    "aria-current": current ? ("true" as const) : undefined,
    className: styles.body,
  };
  const body = (
    <>
      <div className={styles.content}>{children}</div>
      {/* The space keeps the words apart for assistive technologies. */}
      <span className={styles.at}> {at}</span>
    </>
  );
  return (
    <li className={styles.item}>
      <span className={styles.rail}>{marker}</span>
      {href === undefined ? (
        <div {...shared}>{body}</div>
      ) : (
        <a href={href} onClick={follow} {...shared}>
          <WithinLink value={true}>{body}</WithinLink>
        </a>
      )}
    </li>
  );
}

/** What a person or an AI agent said, with their icon on the line. */
function Message({ from, name, children, ...moment }: TimelineMessageProps) {
  const styles = timeline({ kind: "message" });
  const { icon, label } = actorKinds[from];
  return (
    <Item
      {...moment}
      styles={styles}
      marker={
        <span className={styles.icon}>
          <Icon icon={icon} label={label} />
        </span>
      }
    >
      <span className={styles.name}>{name}</span> <div>{children}</div>
    </Item>
  );
}

/** Something that happened between messages, with a dot on the line. */
function Entry({ attention, children, ...moment }: TimelineEntryProps) {
  const styles = timeline({ kind: "entry" });
  return (
    <Item
      {...moment}
      styles={styles}
      marker={<span data-attention={attention ? "" : undefined} className={styles.dot} />}
    >
      {children}
    </Item>
  );
}

/** What happened, in order, along a line. `Root` says how to use it. */
export const Timeline = { Root, Message, Entry };
